// lib/finance-db.js — Finance & Accounting (v3, rebuilt 2026-12)
//
// Accounting policy (IFRS-style, single functional currency JOD, accrual basis):
//  • Every business event posts ONE balanced double-entry journal entry. The entry,
//    its lines, the account balance cache and the business row it belongs to are
//    written in a single database transaction — either all of it lands or none of it.
//  • A posted entry is never edited or deleted. Corrections post a reversing entry
//    (reversal_of_id → the original), so the ledger keeps a full audit trail.
//  • Revenue (IFRS 15) is recognised when a sale is approved: DR cash for what was
//    collected, DR receivables for the rest, CR revenue for the full price.
//    Later collections clear the receivable; refunds go to the contra-revenue account.
//  • The business is not registered for sales tax: no output VAT on sales, and tax
//    paid on purchases is part of the expense's cost.
//  • Commissions (IAS 19 short-term benefits) are accrued at month-end close:
//    DR commission expense / CR commissions payable; paying them clears the liability.
//  • All reports read the general ledger (journal lines), never the business tables,
//    so the P&L, balance sheet and trial balance always agree.
//  • A month whose commissions were closed is locked: no receipt, refund or deletion
//    can be dated inside it (it would silently change commissions already accrued).

import { neon } from '@neondatabase/serverless'
import {
  MONTHLY_TARGET_JOD, COMMISSION_RATE, EXCLUDED_EMPLOYEE_IDS,
  hasSalesTarget, commissionFor, targetProgress, roundJod,
} from './commission-policy.js'

const sql = neon(process.env.DATABASE_URL || process.env.POSTGRES_URL)

export const FISCAL_YEAR_START = '2026-08-01'
export const BASE_CURRENCY = 'JOD'

// ─── Chart-of-accounts maps ───────────────────────────────────────────────
const PAYMENT_ACCOUNT = {
  cash: '1000', bank: '1010', transfer: '1010', manual: '1010', cliq: '1010',
  bank_alfan: '1011', stripe: '1020', paypal: '1030', crypto: '1040',
}
const CASH_ACCOUNTS = ['1000', '1010', '1011', '1020', '1030', '1040']
const AR = '1100'                // Accounts receivable
const AP = '2000'                // Accounts payable
const COMMISSIONS_PAYABLE = '2020'
const CONTRA_REVENUE = '4040'    // Sales returns & allowances
const GATEWAY_FEES = '5130'
const COMMISSION_EXPENSE = '5040'

const REVENUE_ACCOUNT = { course: '4000', bundle: '4000', consultation: '4010', coaching: '4010', other: '4020' }

const EXPENSE_ACCOUNT_MAP = {
  'Marketing': '5000', 'Ads': '5000', 'Meta Ads': '5160', 'Hosting': '5010',
  'Software': '5020', 'Monthly Subscription': '5140', 'Employees': '5030',
  'Freelancers': '5050', 'Office': '5060', 'Taxes': '5100', 'Utilities': '5110',
  'Travel': '5070', 'Education': '5080', 'Equipment': '5090', 'Phone': '5150',
  'Other': '5120',
}

const payAccount = method => PAYMENT_ACCOUNT[method] || '1010'
const money = v => roundJod(parseFloat(v) || 0)
const pf = v => parseFloat(v || 0)

// Today's date in Jordan (the business's calendar), YYYY-MM-DD.
export function todayJordan() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Amman' }).format(new Date())
}
function dateOnly(d) {
  if (!d) return todayJordan()
  if (d instanceof Date) return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Amman' }).format(d)
  return String(d).slice(0, 10)
}
function monthBounds(year, month) {
  const y = parseInt(year), m = parseInt(month)
  const from = `${y}-${String(m).padStart(2, '0')}-01`
  const to = `${y}-${String(m).padStart(2, '0')}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`
  return { from, to }
}

// ─── Sequences ────────────────────────────────────────────────────────────
async function nextSeq(seqName, prefix, pad = 6, date) {
  const [{ n }] = await sql.query(`SELECT NEXTVAL('${seqName}')::int AS n`)
  const y = dateOnly(date).slice(0, 4)
  return `${prefix}-${y}-${String(n).padStart(pad, '0')}`
}
async function nextId(table) {
  const [{ id }] = await sql.query(`SELECT NEXTVAL('${table}_id_seq')::int AS id`)
  return id
}

// ─── Audit ────────────────────────────────────────────────────────────────
function auditQuery(actor, role, action, entity, entityId, before, after) {
  return sql`
    INSERT INTO fin_audit_log (actor_username, actor_role, action, entity_type, entity_id, before_state, after_state)
    VALUES (${actor || 'system'}, ${role || 'admin'}, ${action}, ${entity}, ${entityId || null},
            ${before ? JSON.stringify(before) : null}, ${after ? JSON.stringify(after) : null})
  `
}
export async function writeFinAudit(actor, role, action, entity, entityId, before, after) {
  await auditQuery(actor, role, action, entity, entityId, before, after)
}

// ─── Core double-entry engine ─────────────────────────────────────────────

// Validates and normalises lines: positive amounts, one side per line, balanced,
// zero lines dropped. Throws on anything that is not a proper entry.
function normaliseLines(lines) {
  const out = []
  for (const l of lines) {
    const debit = money(l.debit), credit = money(l.credit)
    if (debit < 0 || credit < 0) throw new Error('Journal line amounts cannot be negative')
    if (debit > 0 && credit > 0) throw new Error('A journal line is either a debit or a credit')
    if (debit === 0 && credit === 0) continue
    if (!l.accountCode) throw new Error('Journal line without account')
    out.push({ code: String(l.accountCode), debit, credit, descr: l.description || null })
  }
  if (out.length < 2) throw new Error('A journal entry needs at least two lines')
  const dr = roundJod(out.reduce((s, l) => s + l.debit, 0))
  const cr = roundJod(out.reduce((s, l) => s + l.credit, 0))
  if (Math.abs(dr - cr) > 0.0005) throw new Error(`Unbalanced journal entry: DR ${dr} ≠ CR ${cr}`)
  return out
}

async function assertAccountsExist(codes) {
  const uniq = [...new Set(codes)]
  const rows = await sql`SELECT code FROM fin_accounts WHERE code = ANY(${uniq}) AND NOT is_deleted`
  const found = new Set(rows.map(r => r.code))
  const missing = uniq.filter(c => !found.has(c))
  if (missing.length) throw new Error(`Account not found: ${missing.join(', ')}`)
}

// Prepares a journal entry: allocates its id and number and returns the queries
// that write it. The caller runs them inside sql.transaction() together with the
// business-row writes, so nothing can be half-posted.
async function prepareEntry({ date, description, sourceType, sourceId, sourceRef, actor, lines, reversalOfId = null }) {
  const clean = normaliseLines(lines)
  await assertAccountsExist(clean.map(l => l.code))
  const entryDate = dateOnly(date)
  const [{ id, n }] = await sql`
    SELECT NEXTVAL('fin_journal_entries_id_seq')::int AS id,
           NEXTVAL('fin_journal_seq')::int AS n
  `
  const number = `JE-${entryDate.slice(0, 4)}-${String(n).padStart(7, '0')}`
  const payload = JSON.stringify(clean)
  const queries = [
    sql`
      INSERT INTO fin_journal_entries
        (id, entry_number, entry_date, description, source_type, source_id, source_ref, created_by, reversal_of_id, is_posted)
      VALUES (${id}, ${number}, ${entryDate}, ${description || null}, ${sourceType || null},
              ${sourceId || null}, ${sourceRef || null}, ${actor || 'system'}, ${reversalOfId}, TRUE)
    `,
    sql`
      INSERT INTO fin_journal_lines (entry_id, account_id, debit, credit, description)
      SELECT ${id}, a.id, v.debit, v.credit, v.descr
      FROM jsonb_to_recordset(${payload}::jsonb) AS v(code text, debit numeric, credit numeric, descr text)
      JOIN fin_accounts a ON a.code = v.code AND NOT a.is_deleted
    `,
    // Guard inside the transaction: if any line failed to land or the entry is not
    // balanced, the cast below raises and the whole transaction rolls back.
    sql`
      SELECT CASE WHEN COUNT(*) <> ${clean.length}
                    OR ABS(COALESCE(SUM(debit), 0) - COALESCE(SUM(credit), 0)) > 0.0005
             THEN ('unbalanced or incomplete journal entry ' || COUNT(*))::int END AS guard
      FROM fin_journal_lines WHERE entry_id = ${id}
    `,
    sql`
      UPDATE fin_accounts a SET balance = a.balance + d.delta
      FROM (
        SELECT jl.account_id,
               SUM(CASE WHEN fa.type IN ('asset', 'expense') THEN jl.debit - jl.credit
                        ELSE jl.credit - jl.debit END) AS delta
        FROM fin_journal_lines jl JOIN fin_accounts fa ON fa.id = jl.account_id
        WHERE jl.entry_id = ${id}
        GROUP BY jl.account_id
      ) d
      WHERE a.id = d.account_id
    `,
  ]
  return { id, number, date: entryDate, queries }
}

// Posts a reversing entry for every given entry that is not already reversed.
// Returns the prepared queries (to run in the caller's transaction).
async function prepareReversals(entryIds, { date, reason, actor } = {}) {
  const ids = [...new Set(entryIds.filter(Boolean))]
  if (!ids.length) return []
  const entries = await sql`
    SELECT je.id, je.entry_number, je.entry_date::text AS entry_date, je.description
    FROM fin_journal_entries je
    WHERE je.id = ANY(${ids}) AND NOT je.is_deleted AND je.reversal_of_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM fin_journal_entries r WHERE r.reversal_of_id = je.id AND NOT r.is_deleted)
  `
  const queries = []
  for (const e of entries) {
    const lines = await sql`
      SELECT fa.code, jl.debit::numeric AS debit, jl.credit::numeric AS credit, jl.description
      FROM fin_journal_lines jl JOIN fin_accounts fa ON fa.id = jl.account_id
      WHERE jl.entry_id = ${e.id} ORDER BY jl.id
    `
    const prepared = await prepareEntry({
      date: date || e.entry_date,
      description: `Reversal of ${e.entry_number}${reason ? ' — ' + reason : ''}`,
      sourceType: 'reversal', sourceId: e.id, sourceRef: e.entry_number, actor,
      reversalOfId: e.id,
      lines: lines.map(l => ({ accountCode: l.code, debit: pf(l.credit), credit: pf(l.debit), description: `Reversal: ${l.description || ''}` })),
    })
    queries.push(...prepared.queries)
  }
  return queries
}

// ─── Period lock ──────────────────────────────────────────────────────────
// A month is closed once its commissions were accrued (fin_periods row).
export async function isPeriodClosed(year, month) {
  const rows = await sql`SELECT 1 FROM fin_periods WHERE period_year = ${parseInt(year)} AND period_month = ${parseInt(month)} LIMIT 1`
  return rows.length > 0
}
async function assertPeriodOpen(date, what = 'هذه العملية') {
  const d = dateOnly(date)
  const y = parseInt(d.slice(0, 4)), m = parseInt(d.slice(5, 7))
  if (await isPeriodClosed(y, m)) {
    throw new Error(`شهر ${m}/${y} مقفل (تم احتساب عمولاته) — لا يمكن تسجيل ${what} بتاريخ داخله. استخدم تاريخاً في شهر مفتوح.`)
  }
}

// ─── Dashboard ────────────────────────────────────────────────────────────
function periodRange({ period = 'month', year, month, dateFrom, dateTo }) {
  const today = todayJordan()
  const y = parseInt(year || today.slice(0, 4))
  const m = parseInt(month || today.slice(5, 7))
  if (period === 'custom' && dateFrom && dateTo) return { from: dateFrom, to: dateTo, y, m }
  if (period === 'day') return { from: today, to: today, y, m }
  if (period === 'week') {
    const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - d.getUTCDay())
    return { from: d.toISOString().slice(0, 10), to: today, y, m }
  }
  if (period === 'year') return { from: `${y}-01-01`, to: `${y}-12-31`, y, m }
  return { ...monthBounds(y, m), y, m }
}

// Revenue / expenses of a period straight from the ledger.
async function ledgerPL(from, to) {
  const [row] = await sql`
    SELECT
      COALESCE(SUM(CASE WHEN fa.type = 'revenue' THEN jl.credit - jl.debit END), 0)::numeric AS revenue,
      COALESCE(SUM(CASE WHEN fa.type = 'expense' THEN jl.debit - jl.credit END), 0)::numeric AS expenses
    FROM fin_journal_lines jl
    JOIN fin_journal_entries je ON je.id = jl.entry_id AND NOT je.is_deleted
    JOIN fin_accounts fa ON fa.id = jl.account_id
    WHERE je.entry_date BETWEEN ${from}::date AND ${to}::date
  `
  return { revenue: pf(row.revenue), expenses: pf(row.expenses) }
}

// Ledger balance of accounts as of a date (normal-side sign).
async function accountBalances(codes, asOf) {
  const rows = await sql`
    SELECT fa.code,
      COALESCE(SUM(CASE WHEN fa.type IN ('asset','expense') THEN jl.debit - jl.credit ELSE jl.credit - jl.debit END), 0)::numeric AS bal
    FROM fin_accounts fa
    LEFT JOIN fin_journal_lines jl ON jl.account_id = fa.id
     AND jl.entry_id IN (SELECT id FROM fin_journal_entries WHERE NOT is_deleted AND entry_date <= ${asOf}::date)
    WHERE fa.code = ANY(${codes})
    GROUP BY fa.code
  `
  return Object.fromEntries(rows.map(r => [r.code, pf(r.bal)]))
}

export async function getFinanceDashboard(opts = {}) {
  const { from, to, y, m } = periodRange(opts)
  const prev = monthBounds(m === 1 ? y - 1 : y, m === 1 ? 12 : m - 1)

  const [pl, prevPl, cashRows, balances, salesCount] = await Promise.all([
    ledgerPL(from, to),
    ledgerPL(prev.from, prev.to),
    sql`
      SELECT
        COALESCE(SUM(amount) FILTER (WHERE payment_type = 'receipt'), 0)::numeric AS receipts,
        COALESCE(SUM(amount) FILTER (WHERE payment_type = 'refund'), 0)::numeric  AS refunds
      FROM fin_payments
      WHERE NOT is_deleted AND sale_id IS NOT NULL
        AND payment_date BETWEEN ${from}::date AND ${to}::date
    `,
    accountBalances([AR, COMMISSIONS_PAYABLE, ...CASH_ACCOUNTS], todayJordan()),
    sql`SELECT COUNT(*)::int AS cnt FROM fin_sales WHERE NOT is_deleted AND payment_status <> 'cancelled'
        AND sale_date BETWEEN ${from}::date AND ${to}::date`,
  ])
  const [wdPending] = await sql`SELECT COALESCE(SUM(amount),0)::numeric AS t, COUNT(*)::int AS c FROM fin_withdrawals WHERE NOT is_deleted AND status NOT IN ('rejected','paid')`
  const [arCount] = await sql`SELECT COUNT(*)::int AS c FROM fin_sales WHERE NOT is_deleted AND total - amount_paid - COALESCE(written_off_amount,0) > 0.0005`

  const saleFilter = sql`NOT s.is_deleted AND s.payment_status <> 'cancelled' AND s.sale_date BETWEEN ${from}::date AND ${to}::date`
  const [bySource, byProduct, byEmployee, byMethod, byCountry, trend] = await Promise.all([
    sql`SELECT COALESCE(source,'Direct') AS name, SUM(total)::numeric AS total, COUNT(*)::int AS cnt FROM fin_sales s WHERE ${saleFilter} GROUP BY 1 ORDER BY total DESC LIMIT 8`,
    sql`SELECT COALESCE(product_name, product_type) AS name, SUM(total)::numeric AS total, COUNT(*)::int AS cnt FROM fin_sales s WHERE ${saleFilter} GROUP BY 1 ORDER BY total DESC`,
    sql`SELECT e.name, SUM(s.total)::numeric AS total, COUNT(*)::int AS cnt FROM fin_sales s JOIN employees e ON e.id = s.employee_id WHERE ${saleFilter} GROUP BY e.id, e.name ORDER BY total DESC LIMIT 10`,
    sql`SELECT COALESCE(payment_method,'Unknown') AS name, SUM(total)::numeric AS total, COUNT(*)::int AS cnt FROM fin_sales s WHERE ${saleFilter} GROUP BY 1 ORDER BY total DESC`,
    sql`SELECT COALESCE(customer_country,'Unknown') AS name, SUM(total)::numeric AS total, COUNT(*)::int AS cnt FROM fin_sales s WHERE ${saleFilter} GROUP BY 1 ORDER BY total DESC LIMIT 10`,
    sql`
      SELECT EXTRACT(YEAR FROM je.entry_date)::int AS yr, EXTRACT(MONTH FROM je.entry_date)::int AS mo,
        COALESCE(SUM(CASE WHEN fa.type = 'revenue' THEN jl.credit - jl.debit END), 0)::numeric AS revenue,
        COALESCE(SUM(CASE WHEN fa.type = 'expense' THEN jl.debit - jl.credit END), 0)::numeric AS expenses
      FROM fin_journal_lines jl
      JOIN fin_journal_entries je ON je.id = jl.entry_id AND NOT je.is_deleted
      JOIN fin_accounts fa ON fa.id = jl.account_id
      WHERE je.entry_date >= (${todayJordan()}::date - INTERVAL '12 months')
      GROUP BY yr, mo ORDER BY yr, mo
    `,
  ])

  const growth = prevPl.revenue > 0 ? ((pl.revenue - prevPl.revenue) / prevPl.revenue) * 100 : 0
  const cash = CASH_ACCOUNTS.reduce((s, c) => s + (balances[c] || 0), 0)
  const mapRows = rows => rows.map(r => ({ name: r.name, total: pf(r.total), count: r.cnt }))
  return {
    period: { from, to },
    kpis: {
      totalRevenue: pl.revenue,
      totalExpenses: pl.expenses,
      netProfit: roundJod(pl.revenue - pl.expenses),
      cashCollected: roundJod(pf(cashRows[0].receipts) - pf(cashRows[0].refunds)),
      cashBalance: roundJod(cash),
      pendingPayments: roundJod(balances[AR] || 0),   // receivables outstanding (ledger)
      pendingCount: arCount.c,
      pendingCommissions: roundJod(balances[COMMISSIONS_PAYABLE] || 0),
      outstandingWithdrawals: pf(wdPending.t),
      withdrawalCount: wdPending.c,
      monthlyGrowth: growth,
      salesCount: salesCount[0].cnt,
    },
    charts: {
      bySource: mapRows(bySource), byProduct: mapRows(byProduct), byEmployee: mapRows(byEmployee),
      byMethod: mapRows(byMethod), byCountry: mapRows(byCountry),
      trend: trend.map(r => ({ yr: r.yr, mo: r.mo, revenue: pf(r.revenue), count: 0 })),
      expTrend: trend.map(r => ({ yr: r.yr, mo: r.mo, expenses: pf(r.expenses) })),
    },
  }
}

// ─── Sales ────────────────────────────────────────────────────────────────
function saleStatus(total, paid, refunded, writtenOff) {
  if (refunded > 0 && refunded >= paid - 0.0005 && paid > 0 && writtenOff + paid >= total - 0.0005) return 'refunded'
  if (paid <= 0.0005 && writtenOff >= total - 0.0005) return 'cancelled'
  if (paid + writtenOff >= total - 0.0005) return 'paid'
  return paid > 0 ? 'partial' : 'pending'
}

// Records an approved sale. Entry: DR cash (collected now) + DR receivables (rest)
// / CR revenue (full price); a gateway fee is DR fees / CR cash.
// The collected part is also written to fin_payments — the receipt register that
// drives the "collected" figure used for targets and commissions.
export async function createSale(data, actorUsername) {
  const total = money(data.total ?? data.subtotal)
  if (!(total > 0)) throw new Error('مبلغ البيع يجب أن يكون أكبر من صفر')
  const requested = data.paymentStatus
  if (requested === 'cancelled') return null // a cancelled sale is not revenue

  let paid = requested === 'paid' ? total
    : requested === 'pending' ? 0
    : money(data.amountPaid)
  if (paid > total) paid = total
  if (paid < 0) paid = 0
  const fee = money(data.gatewayFee)
  const saleDate = dateOnly(data.saleDate)
  if (paid > 0) await assertPeriodOpen(saleDate, 'مقبوضات')

  const method = data.paymentMethod || 'bank'
  const cashAcc = payAccount(method)
  const revAcc = REVENUE_ACCOUNT[data.productType] || '4020'
  const inv = await nextSeq('fin_invoice_seq', 'INV', 6, saleDate)
  const saleId = await nextId('fin_sales')
  const prod = data.productName || data.productType || ''

  const lines = [
    { accountCode: cashAcc, debit: paid, description: `Receipt ${inv}` },
    { accountCode: AR, debit: roundJod(total - paid), description: `Receivable ${inv}` },
    { accountCode: revAcc, credit: total, description: `Revenue ${inv} — ${prod}` },
  ]
  if (fee > 0) {
    lines.push({ accountCode: GATEWAY_FEES, debit: fee, description: `Gateway fee ${inv}` })
    lines.push({ accountCode: cashAcc, credit: fee, description: `Gateway fee ${inv}` })
  }
  const entry = await prepareEntry({
    date: saleDate, description: `Sale ${inv} — ${data.customerName || ''} — ${prod}`,
    sourceType: 'sale', sourceId: saleId, sourceRef: inv, actor: actorUsername, lines,
  })

  const queries = [
    ...entry.queries,
    sql`
      INSERT INTO fin_sales (
        id, invoice_number, customer_name, customer_email, customer_phone, customer_country,
        employee_id, lead_id, product_type, product_name, course_id,
        subtotal, discount_amount, discount_pct, coupon_code, tax_rate, tax_amount,
        total, amount_paid, gateway_fee, gateway_fee_pct,
        currency, payment_method, payment_status, source, notes, sale_date, journal_entry_id, crm_sale_id
      ) VALUES (
        ${saleId}, ${inv}, ${data.customerName || null}, ${data.customerEmail || null},
        ${data.customerPhone || null}, ${data.customerCountry || null},
        ${data.employeeId || null}, ${data.leadId || null},
        ${data.productType || 'other'}, ${data.productName || null}, ${data.courseId || null},
        ${money(data.subtotal) || total}, ${money(data.discountAmount)}, ${parseFloat(data.discountPct) || 0},
        ${data.couponCode || null}, 0, 0,
        ${total}, ${paid}, ${fee}, ${parseFloat(data.gatewayFeePct) || 0},
        ${BASE_CURRENCY}, ${method}, ${saleStatus(total, paid, 0, 0)}, ${data.source || null},
        ${data.notes || null}, ${saleDate}, ${entry.id}, ${data.crmSaleId || null}
      )
    `,
  ]
  if (paid > 0) {
    const payNo = await nextSeq('fin_payment_seq', 'RCPT', 6, saleDate)
    queries.push(sql`
      INSERT INTO fin_payments (payment_number, payment_type, amount, currency, method, status, sale_id, description, payment_date, journal_entry_id)
      VALUES (${payNo}, 'receipt', ${paid}, ${BASE_CURRENCY}, ${method}, 'completed', ${saleId},
              ${'Initial collection ' + inv}, ${saleDate}, ${entry.id})
    `)
  }
  queries.push(auditQuery(actorUsername, 'admin', 'create_sale', 'sale', saleId, null, { inv, total, paid, entry: entry.number }))
  await sql.transaction(queries)
  return await getSaleById(saleId)
}

export async function getSales({ search = null, status = null, employeeId = null,
  dateFrom = null, dateTo = null, productType = null, page = 1, limit = 50 } = {}) {
  const offset = (page - 1) * limit
  const where = sql`
    NOT s.is_deleted
      AND (${search}::text IS NULL OR s.customer_name ILIKE '%' || ${search} || '%'
                                   OR s.invoice_number ILIKE '%' || ${search} || '%'
                                   OR s.product_name ILIKE '%' || ${search} || '%'
                                   OR s.customer_phone ILIKE '%' || ${search} || '%')
      AND (${status}::varchar      IS NULL OR s.payment_status = ${status})
      AND (${employeeId}::integer  IS NULL OR s.employee_id    = ${employeeId})
      AND (${dateFrom}::date       IS NULL OR s.sale_date      >= ${dateFrom}::date)
      AND (${dateTo}::date         IS NULL OR s.sale_date      <= ${dateTo}::date)
      AND (${productType}::varchar IS NULL OR s.product_type   = ${productType})
  `
  const rows = await sql`
    SELECT s.*, e.name AS employee_name,
           (s.total - s.amount_paid - COALESCE(s.written_off_amount, 0))::numeric AS balance_due
    FROM fin_sales s LEFT JOIN employees e ON e.id = s.employee_id
    WHERE ${where}
    ORDER BY s.sale_date DESC, s.id DESC LIMIT ${limit} OFFSET ${offset}
  `
  const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM fin_sales s WHERE ${where}`
  return { sales: rows, total: n, pages: Math.ceil(n / limit) || 1, page }
}

export async function getSaleById(id) {
  const [s] = await sql`
    SELECT s.*, e.name AS employee_name,
           (s.total - s.amount_paid - COALESCE(s.written_off_amount, 0))::numeric AS balance_due
    FROM fin_sales s LEFT JOIN employees e ON e.id = s.employee_id
    WHERE s.id = ${id} AND NOT s.is_deleted LIMIT 1
  `
  if (!s) return null
  s.payments = await sql`
    SELECT p.id, p.payment_number, p.payment_type, p.amount, p.method, p.payment_date::text, p.description, je.entry_number
    FROM fin_payments p LEFT JOIN fin_journal_entries je ON je.id = p.journal_entry_id
    WHERE p.sale_id = ${id} AND NOT p.is_deleted ORDER BY p.payment_date, p.id
  `
  return s
}

// Non-financial fields only. Amounts, status and refunds change through their
// own events (payment / refund / write-off) so every change has a journal entry.
export async function updateSale(id, updates, actorUsername) {
  const before = await getSaleById(id)
  if (!before) throw new Error('Sale not found')
  await sql.transaction([
    sql`
      UPDATE fin_sales SET
        customer_name    = COALESCE(${updates.customerName ?? null}, customer_name),
        customer_email   = COALESCE(${updates.customerEmail ?? null}, customer_email),
        customer_phone   = COALESCE(${updates.customerPhone ?? null}, customer_phone),
        customer_country = COALESCE(${updates.customerCountry ?? null}, customer_country),
        source           = COALESCE(${updates.source ?? null}, source),
        notes            = COALESCE(${updates.notes ?? null}, notes),
        updated_at       = now()
      WHERE id = ${id}
    `,
    auditQuery(actorUsername, 'admin', 'update_sale', 'sale', id,
      { customer_name: before.customer_name, notes: before.notes },
      { customer_name: updates.customerName, notes: updates.notes }),
  ])
  return await getSaleById(id)
}

// A later collection against a sale: DR cash / CR receivables.
export async function recordSalePayment(id, { amount, date, method, reference } = {}, actorUsername) {
  const sale = await getSaleById(id)
  if (!sale) throw new Error('Sale not found')
  const amt = money(amount)
  const due = money(sale.balance_due)
  if (!(amt > 0)) throw new Error('المبلغ يجب أن يكون أكبر من صفر')
  if (amt > due + 0.0005) throw new Error(`المبلغ أكبر من الرصيد المستحق (${due})`)
  const payDate = dateOnly(date)
  await assertPeriodOpen(payDate, 'مقبوضات')
  const m = method || sale.payment_method || 'bank'

  const payId = await nextId('fin_payments')
  const payNo = await nextSeq('fin_payment_seq', 'RCPT', 6, payDate)
  const entry = await prepareEntry({
    date: payDate, description: `Collection ${payNo} — ${sale.invoice_number} — ${sale.customer_name || ''}`,
    sourceType: 'receipt', sourceId: payId, sourceRef: sale.invoice_number, actor: actorUsername,
    lines: [
      { accountCode: payAccount(m), debit: amt, description: `Collection ${sale.invoice_number}` },
      { accountCode: AR, credit: amt, description: `Receivable cleared ${sale.invoice_number}` },
    ],
  })
  const newPaid = roundJod(pf(sale.amount_paid) + amt)
  await sql.transaction([
    ...entry.queries,
    sql`
      INSERT INTO fin_payments (id, payment_number, payment_type, amount, currency, method, status, reference, sale_id, description, payment_date, journal_entry_id)
      VALUES (${payId}, ${payNo}, 'receipt', ${amt}, ${BASE_CURRENCY}, ${m}, 'completed', ${reference || null}, ${id},
              ${'Collection ' + sale.invoice_number}, ${payDate}, ${entry.id})
    `,
    sql`UPDATE fin_sales SET amount_paid = ${newPaid},
          payment_status = ${saleStatus(pf(sale.total), newPaid, pf(sale.refund_amount), pf(sale.written_off_amount))},
          updated_at = now() WHERE id = ${id}`,
    auditQuery(actorUsername, 'admin', 'sale_payment', 'sale', id, { amount_paid: sale.amount_paid }, { amount_paid: newPaid, entry: entry.number }),
  ])
  return await getSaleById(id)
}

// Refund of money already collected: DR sales returns (contra revenue) / CR cash.
// It reduces the employee's collected total in the month the refund is made.
export async function refundSale(id, { amount, date, method, reason } = {}, actorUsername) {
  const sale = await getSaleById(id)
  if (!sale) throw new Error('Sale not found')
  const amt = money(amount)
  const refundable = roundJod(pf(sale.amount_paid) - pf(sale.refund_amount))
  if (!(amt > 0)) throw new Error('المبلغ يجب أن يكون أكبر من صفر')
  if (amt > refundable + 0.0005) throw new Error(`لا يمكن استرداد أكثر من المقبوض (${refundable})`)
  const refDate = dateOnly(date)
  await assertPeriodOpen(refDate, 'مرتجع')
  const m = method || sale.payment_method || 'bank'

  const payId = await nextId('fin_payments')
  const payNo = await nextSeq('fin_payment_seq', 'RFND', 6, refDate)
  const entry = await prepareEntry({
    date: refDate, description: `Refund ${payNo} — ${sale.invoice_number}${reason ? ' — ' + reason : ''}`,
    sourceType: 'refund', sourceId: payId, sourceRef: sale.invoice_number, actor: actorUsername,
    lines: [
      { accountCode: CONTRA_REVENUE, debit: amt, description: `Refund ${sale.invoice_number}` },
      { accountCode: payAccount(m), credit: amt, description: `Refund paid ${sale.invoice_number}` },
    ],
  })
  const newRefund = roundJod(pf(sale.refund_amount) + amt)
  const refundStatus = newRefund >= pf(sale.amount_paid) - 0.0005 ? 'full' : 'partial'
  await sql.transaction([
    ...entry.queries,
    sql`
      INSERT INTO fin_payments (id, payment_number, payment_type, amount, currency, method, status, sale_id, description, payment_date, journal_entry_id)
      VALUES (${payId}, ${payNo}, 'refund', ${amt}, ${BASE_CURRENCY}, ${m}, 'completed', ${id},
              ${'Refund ' + sale.invoice_number + (reason ? ' — ' + reason : '')}, ${refDate}, ${entry.id})
    `,
    sql`UPDATE fin_sales SET refund_amount = ${newRefund}, refund_status = ${refundStatus},
          refund_reason = COALESCE(${reason || null}, refund_reason), refunded_at = now(),
          payment_status = ${saleStatus(pf(sale.total), pf(sale.amount_paid), newRefund, pf(sale.written_off_amount))},
          updated_at = now() WHERE id = ${id}`,
    auditQuery(actorUsername, 'admin', 'sale_refund', 'sale', id, null, { amount: amt, reason, entry: entry.number }),
  ])
  return await getSaleById(id)
}

// The customer will not pay the rest: cancel the uncollected balance.
// DR sales returns & allowances / CR receivables.
export async function writeOffSaleBalance(id, { date, reason } = {}, actorUsername) {
  const sale = await getSaleById(id)
  if (!sale) throw new Error('Sale not found')
  const due = money(sale.balance_due)
  if (!(due > 0)) throw new Error('لا يوجد رصيد مستحق على هذه البيعة')
  const d = dateOnly(date)
  const entry = await prepareEntry({
    date: d, description: `Balance cancelled — ${sale.invoice_number}${reason ? ' — ' + reason : ''}`,
    sourceType: 'sale_writeoff', sourceId: id, sourceRef: sale.invoice_number, actor: actorUsername,
    lines: [
      { accountCode: CONTRA_REVENUE, debit: due, description: `Uncollected balance cancelled ${sale.invoice_number}` },
      { accountCode: AR, credit: due, description: `Receivable cancelled ${sale.invoice_number}` },
    ],
  })
  const written = roundJod(pf(sale.written_off_amount) + due)
  await sql.transaction([
    ...entry.queries,
    sql`UPDATE fin_sales SET written_off_amount = ${written},
          payment_status = ${saleStatus(pf(sale.total), pf(sale.amount_paid), pf(sale.refund_amount), written)},
          notes = CASE WHEN ${reason || null}::text IS NULL THEN notes ELSE COALESCE(notes || ' | ', '') || ${'Balance cancelled: ' + (reason || '')} END,
          updated_at = now() WHERE id = ${id}`,
    auditQuery(actorUsername, 'admin', 'sale_writeoff', 'sale', id, null, { amount: due, reason, entry: entry.number }),
  ])
  return await getSaleById(id)
}

// A sale entered by mistake: every entry that belongs to it is reversed on its own
// date (the sale disappears from those periods), and the sale and its receipts are
// marked deleted. Refused when any of its money falls in a closed month — then the
// correct treatment is a refund in the current month.
export async function softDeleteSale(id, actorUsername) {
  const [sale] = await sql`SELECT * FROM fin_sales WHERE id = ${id} AND NOT is_deleted`
  if (!sale) return
  const payments = await sql`SELECT id, payment_date::text AS d, journal_entry_id FROM fin_payments WHERE sale_id = ${id} AND NOT is_deleted`
  for (const p of payments) await assertPeriodOpen(p.d, 'حذف بيعة لها مقبوضات')
  const writeoffs = await sql`SELECT id FROM fin_journal_entries WHERE source_type = 'sale_writeoff' AND source_id = ${id} AND NOT is_deleted`
  const entryIds = [sale.journal_entry_id, ...payments.map(p => p.journal_entry_id), ...writeoffs.map(w => w.id)]
  const reversals = await prepareReversals(entryIds, { reason: `sale ${sale.invoice_number} deleted`, actor: actorUsername })
  await sql.transaction([
    ...reversals,
    sql`UPDATE fin_payments SET is_deleted = TRUE WHERE sale_id = ${id}`,
    sql`UPDATE fin_sales SET is_deleted = TRUE, deleted_at = now() WHERE id = ${id}`,
    auditQuery(actorUsername, 'admin', 'delete_sale', 'sale', id, { invoice: sale.invoice_number, total: sale.total }, null),
  ])
}

// ─── Expenses ─────────────────────────────────────────────────────────────
// Approved + paid: DR expense / CR cash. Approved + unpaid: DR expense / CR payables
// (paying later: DR payables / CR cash). Pending approval: nothing is posted.
// Tax on a purchase is part of its cost (the business is not VAT-registered).
function expenseLines(exp, creditAccount) {
  const total = money(pf(exp.amount) + pf(exp.tax_amount))
  return [
    { accountCode: EXPENSE_ACCOUNT_MAP[exp.category] || '5120', debit: total, description: exp.description || exp.category },
    { accountCode: creditAccount, credit: total, description: `${exp.expense_number}${exp.vendor ? ' — ' + exp.vendor : ''}` },
  ]
}

export async function createExpense(data, actorUsername) {
  const amount = money(data.amount), tax = money(data.taxAmount)
  if (!(amount > 0)) throw new Error('المبلغ يجب أن يكون أكبر من صفر')
  const total = roundJod(amount + tax)
  const expDate = dateOnly(data.expenseDate)
  const approval = data.approvalStatus || 'approved'
  const payStatus = data.paymentStatus || 'paid'
  const expNo = await nextSeq('fin_expense_seq', 'EXP', 6, expDate)
  const expId = await nextId('fin_expenses')
  const row = { amount, tax_amount: tax, category: data.category, description: data.description, vendor: data.vendor, expense_number: expNo }

  let entry = null
  if (approval === 'approved') {
    entry = await prepareEntry({
      date: expDate, description: `Expense ${expNo} — ${data.category}${data.vendor ? ' — ' + data.vendor : ''}`,
      sourceType: 'expense', sourceId: expId, sourceRef: expNo, actor: actorUsername,
      lines: expenseLines(row, payStatus === 'paid' ? payAccount(data.paymentMethod) : AP),
    })
  }
  await sql.transaction([
    ...(entry ? entry.queries : []),
    sql`
      INSERT INTO fin_expenses (
        id, expense_number, category, sub_category, vendor, description,
        amount, currency, tax_amount, total_amount, employee_id, payment_method, payment_status,
        approval_status, approved_by, approved_at, is_recurring, recurrence_pattern, recurrence_end_date,
        expense_date, notes, journal_entry_id
      ) VALUES (
        ${expId}, ${expNo}, ${data.category}, ${data.subCategory || null}, ${data.vendor || null}, ${data.description || null},
        ${amount}, ${BASE_CURRENCY}, ${tax}, ${total}, ${data.employeeId || null}, ${data.paymentMethod || null}, ${payStatus},
        ${approval}, ${approval === 'approved' ? actorUsername : null}, ${approval === 'approved' ? new Date().toISOString() : null},
        ${!!data.isRecurring}, ${data.recurrencePattern || null}, ${data.recurrenceEndDate || null},
        ${expDate}, ${data.notes || null}, ${entry ? entry.id : null}
      )
    `,
    auditQuery(actorUsername, 'admin', 'create_expense', 'expense', expId, null, { expNo, total, entry: entry?.number || null }),
  ])
  const [exp] = await sql`SELECT * FROM fin_expenses WHERE id = ${expId}`
  return exp
}

export async function getExpenses({ search = null, category = null, status = null,
  dateFrom = null, dateTo = null, page = 1, limit = 50 } = {}) {
  const offset = (page - 1) * limit
  const where = sql`
    NOT ex.is_deleted
      AND (${search}::text IS NULL OR ex.vendor ILIKE '%' || ${search} || '%'
                                   OR ex.description ILIKE '%' || ${search} || '%'
                                   OR ex.expense_number ILIKE '%' || ${search} || '%')
      AND (${category}::varchar IS NULL OR ex.category = ${category})
      AND (${status}::varchar   IS NULL OR ex.approval_status = ${status})
      AND (${dateFrom}::date    IS NULL OR ex.expense_date >= ${dateFrom}::date)
      AND (${dateTo}::date      IS NULL OR ex.expense_date <= ${dateTo}::date)
  `
  const rows = await sql`
    SELECT ex.*, e.name AS employee_name
    FROM fin_expenses ex LEFT JOIN employees e ON e.id = ex.employee_id
    WHERE ${where}
    ORDER BY ex.expense_date DESC, ex.id DESC LIMIT ${limit} OFFSET ${offset}
  `
  const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM fin_expenses ex WHERE ${where}`
  return { expenses: rows, total: n, pages: Math.ceil(n / limit) || 1, page }
}

export async function updateExpense(id, updates, actorUsername) {
  const [before] = await sql`SELECT * FROM fin_expenses WHERE id = ${id} AND NOT is_deleted LIMIT 1`
  if (!before) throw new Error('Expense not found')
  const queries = []
  const newApproval = updates.approvalStatus || before.approval_status
  const newPayStatus = updates.paymentStatus || before.payment_status

  // Becomes approved → recognise the expense now.
  if (newApproval === 'approved' && before.approval_status !== 'approved' && !before.journal_entry_id) {
    const entry = await prepareEntry({
      date: before.expense_date, description: `Expense ${before.expense_number} — ${before.category}`,
      sourceType: 'expense', sourceId: id, sourceRef: before.expense_number, actor: actorUsername,
      lines: expenseLines(before, newPayStatus === 'paid' ? payAccount(before.payment_method) : AP),
    })
    queries.push(...entry.queries, sql`UPDATE fin_expenses SET journal_entry_id = ${entry.id} WHERE id = ${id}`)
  } else if (before.approval_status === 'approved' && before.payment_status !== 'paid' && newPayStatus === 'paid') {
    // Approved on credit earlier, paid now → settle the payable.
    const total = money(before.total_amount)
    const entry = await prepareEntry({
      date: todayJordan(), description: `Payment of ${before.expense_number} — ${before.vendor || before.category}`,
      sourceType: 'expense_payment', sourceId: id, sourceRef: before.expense_number, actor: actorUsername,
      lines: [
        { accountCode: AP, debit: total, description: `Payable settled ${before.expense_number}` },
        { accountCode: payAccount(updates.paymentMethod || before.payment_method), credit: total, description: `Paid ${before.expense_number}` },
      ],
    })
    queries.push(...entry.queries)
  } else if (before.approval_status === 'approved' && newApproval !== 'approved') {
    throw new Error('مصروف معتمد ومرحّل لا يُلغى اعتماده — احذفه ليتم قيد عكسي')
  }

  queries.push(
    sql`
      UPDATE fin_expenses SET
        approval_status = ${newApproval},
        approval_notes  = COALESCE(${updates.approvalNotes ?? null}, approval_notes),
        approved_by     = CASE WHEN ${newApproval} = 'approved' AND approved_by IS NULL THEN ${actorUsername} ELSE approved_by END,
        approved_at     = CASE WHEN ${newApproval} = 'approved' AND approved_at IS NULL THEN now() ELSE approved_at END,
        payment_status  = ${newPayStatus},
        payment_method  = COALESCE(${updates.paymentMethod ?? null}, payment_method),
        notes           = COALESCE(${updates.notes ?? null}, notes),
        updated_at      = now()
      WHERE id = ${id}
    `,
    auditQuery(actorUsername, 'admin', 'update_expense', 'expense', id,
      { approval_status: before.approval_status, payment_status: before.payment_status },
      { approval_status: newApproval, payment_status: newPayStatus }),
  )
  await sql.transaction(queries)
  const [after] = await sql`SELECT * FROM fin_expenses WHERE id = ${id}`
  return after
}

export async function softDeleteExpense(id, actorUsername) {
  const [exp] = await sql`SELECT * FROM fin_expenses WHERE id = ${id} AND NOT is_deleted`
  if (!exp) return
  const entries = await sql`SELECT id FROM fin_journal_entries WHERE source_type IN ('expense','expense_payment') AND source_id = ${id} AND NOT is_deleted`
  const reversals = await prepareReversals([exp.journal_entry_id, ...entries.map(e => e.id)],
    { reason: `expense ${exp.expense_number} deleted`, actor: actorUsername })
  await sql.transaction([
    ...reversals,
    sql`UPDATE fin_expenses SET is_deleted = TRUE, deleted_at = now() WHERE id = ${id}`,
    auditQuery(actorUsername, 'admin', 'delete_expense', 'expense', id, { expense_number: exp.expense_number, total: exp.total_amount }, null),
  ])
}

// ─── Owner capital deposits ───────────────────────────────────────────────
export async function createDeposit({ depositDate, amount, ownerName, paymentMethod, description, debitAccount, creditAccount, actor } = {}) {
  const amt = money(amount)
  if (!(amt > 0)) throw new Error('المبلغ يجب أن يكون أكبر من صفر')
  if (!debitAccount || !creditAccount || debitAccount === creditAccount) throw new Error('اختر حسابين مختلفين للقيد')
  const d = dateOnly(depositDate)
  const depId = await nextId('fin_deposits')
  const [{ n }] = await sql`SELECT NEXTVAL('fin_deposit_seq')::int AS n`
  const depositNumber = `DEP-${d.slice(0, 4)}-${String(n).padStart(5, '0')}`
  const entry = await prepareEntry({
    date: d, description: `إيداع رأس مال — ${ownerName}${description ? ': ' + description : ''}`,
    sourceType: 'deposit', sourceId: depId, sourceRef: depositNumber, actor: actor || 'admin',
    lines: [
      { accountCode: debitAccount, debit: amt, description: `Deposit ${depositNumber}` },
      { accountCode: creditAccount, credit: amt, description: `Deposit ${depositNumber}` },
    ],
  })
  await sql.transaction([
    ...entry.queries,
    sql`
      INSERT INTO fin_deposits (id, deposit_number, deposit_date, amount, owner_name, payment_method, description, debit_account, credit_account, created_by, journal_entry_id)
      VALUES (${depId}, ${depositNumber}, ${d}, ${amt}, ${ownerName}, ${paymentMethod || 'bank'}, ${description || null},
              ${debitAccount}, ${creditAccount}, ${actor || 'admin'}, ${entry.id})
    `,
    auditQuery(actor || 'admin', 'admin', 'create_deposit', 'deposit', depId, null, { depositNumber, amount: amt, ownerName, entry: entry.number }),
  ])
  return { id: depId, depositNumber }
}

export async function getDeposits({ page = 1, limit = 20 } = {}) {
  const offset = (page - 1) * limit
  const [{ total }] = await sql`SELECT COUNT(*)::int AS total FROM fin_deposits WHERE NOT is_deleted`
  const deposits = await sql`
    SELECT d.*, je.entry_number
    FROM fin_deposits d LEFT JOIN fin_journal_entries je ON je.id = d.journal_entry_id
    WHERE NOT d.is_deleted
    ORDER BY d.deposit_date DESC, d.id DESC
    LIMIT ${limit} OFFSET ${offset}
  `
  return { deposits, total, pages: Math.ceil(total / limit) || 1 }
}

export async function softDeleteDeposit(id, actorUsername) {
  const [dep] = await sql`SELECT * FROM fin_deposits WHERE id = ${id} AND NOT is_deleted`
  if (!dep) return
  const reversals = await prepareReversals([dep.journal_entry_id], { reason: `deposit ${dep.deposit_number} deleted`, actor: actorUsername })
  await sql.transaction([
    ...reversals,
    sql`UPDATE fin_deposits SET is_deleted = TRUE, deleted_at = now() WHERE id = ${id}`,
    auditQuery(actorUsername, 'admin', 'delete_deposit', 'deposit', id, { deposit_number: dep.deposit_number, amount: dep.amount }, null),
  ])
}

// ─── Commissions ──────────────────────────────────────────────────────────

// Money each employee actually collected in [from, to]: receipts minus refunds,
// by the date the money moved, for sales attributed to that employee.
export async function getCollectedByEmployee(from, to) {
  const rows = await sql`
    SELECT s.employee_id,
      COALESCE(SUM(CASE WHEN p.payment_type = 'receipt' THEN p.amount
                        WHEN p.payment_type = 'refund'  THEN -p.amount ELSE 0 END), 0)::numeric AS collected
    FROM fin_payments p
    JOIN fin_sales s ON s.id = p.sale_id AND NOT s.is_deleted
    WHERE NOT p.is_deleted AND s.employee_id IS NOT NULL
      AND p.payment_date BETWEEN ${from}::date AND ${to}::date
    GROUP BY s.employee_id
  `
  return Object.fromEntries(rows.map(r => [r.employee_id, roundJod(pf(r.collected))]))
}

export async function getCollectedForMonth(year, month) {
  const { from, to } = monthBounds(year, month)
  return await getCollectedByEmployee(from, to)
}

// Employee's commission payable balance: accrued − paid out (commission rows paid
// + withdrawals paid).
async function commissionBalance(employeeId) {
  const [row] = await sql`
    SELECT
      (SELECT COALESCE(SUM(final_amount), 0) FROM fin_commissions
        WHERE employee_id = ${employeeId} AND NOT is_deleted AND status <> 'paid')::numeric AS unpaid,
      (SELECT COALESCE(SUM(amount), 0) FROM fin_withdrawals
        WHERE employee_id = ${employeeId} AND NOT is_deleted AND status = 'paid')::numeric AS withdrawn
  `
  return roundJod(pf(row.unpaid) - pf(row.withdrawn))
}

export function getCommissionPolicy() {
  return { target: MONTHLY_TARGET_JOD, rate: COMMISSION_RATE, excludedEmployeeIds: EXCLUDED_EMPLOYEE_IDS }
}

// The month's commission sheet: for each employee, collected vs target and the
// commission (projected while the month is open, accrued once it is closed).
export async function getCommissions({ year, month, employeeId = null, status = null } = {}) {
  const today = todayJordan()
  const y = parseInt(year || today.slice(0, 4))
  const m = parseInt(month || today.slice(5, 7))
  const { from, to } = monthBounds(y, m)
  const [collected, closed, employees, rows] = await Promise.all([
    getCollectedByEmployee(from, to),
    isPeriodClosed(y, m),
    sql`SELECT id, name, username, deleted_at FROM employees ORDER BY name`,
    sql`
      SELECT c.*, e.name AS employee_name, je.entry_number
      FROM fin_commissions c
      JOIN employees e ON e.id = c.employee_id
      LEFT JOIN fin_journal_entries je ON je.id = c.journal_entry_id
      WHERE NOT c.is_deleted AND c.period_year = ${y} AND c.period_month = ${m}
        AND (${employeeId}::integer IS NULL OR c.employee_id = ${employeeId})
        AND (${status}::varchar     IS NULL OR c.status      = ${status})
      ORDER BY c.created_at DESC
    `,
  ])
  const [closeInfo] = closed ? await sql`SELECT closed_at, closed_by FROM fin_periods WHERE period_year = ${y} AND period_month = ${m}` : [null]

  const sheet = employees
    .filter(e => !e.deleted_at || collected[e.id])
    .filter(e => !employeeId || e.id === parseInt(employeeId))
    .map(e => {
      const col = collected[e.id] || 0
      const accrued = rows.filter(r => r.employee_id === e.id)
      const accruedAmount = roundJod(accrued.reduce((s, r) => s + pf(r.final_amount), 0))
      return {
        id: e.id, name: e.name, username: e.username,
        hasTarget: hasSalesTarget(e.id),
        target: hasSalesTarget(e.id) ? MONTHLY_TARGET_JOD : 0,
        collected: col,
        progress: targetProgress(e.id, col),
        qualifies: hasSalesTarget(e.id) && col >= MONTHLY_TARGET_JOD,
        projectedCommission: commissionFor(e.id, col),
        accruedCommission: accruedAmount,
        paid: roundJod(accrued.filter(r => r.status === 'paid').reduce((s, r) => s + pf(r.final_amount), 0)),
      }
    })
    .sort((a, b) => (b.hasTarget - a.hasTarget) || (b.collected - a.collected))

  const totalAccrued = roundJod(rows.reduce((s, r) => s + pf(r.final_amount), 0))
  const totalPaid = roundJod(rows.filter(r => r.status === 'paid').reduce((s, r) => s + pf(r.final_amount), 0))
  return {
    period: { year: y, month: m, from, to, closed, closedAt: closeInfo?.closed_at || null, closedBy: closeInfo?.closed_by || null,
              canClose: !closed && today > to },
    policy: getCommissionPolicy(),
    sheet,
    commissions: rows,
    // kept for older UI pieces
    leaderboard: sheet.map(s => ({ id: s.id, name: s.name, username: s.username, total: s.accruedCommission || s.projectedCommission, paid: s.paid, pending_amt: roundJod(s.accruedCommission - s.paid), sales: 0 })),
    totals: {
      total: closed ? totalAccrued : roundJod(sheet.reduce((s, r) => s + r.projectedCommission, 0)),
      paid: totalPaid,
      pending: roundJod(totalAccrued - totalPaid),
      collected: roundJod(sheet.reduce((s, r) => s + r.collected, 0)),
    },
  }
}

// Month-end close: accrue the month's commissions and lock the month.
// Entry per qualifying employee, dated the last day of the month:
//   DR 5040 commission expense / CR 2020 commissions payable.
export async function closeCommissionMonth(year, month, actorUsername) {
  const y = parseInt(year), m = parseInt(month)
  if (!y || !m || m < 1 || m > 12) throw new Error('شهر غير صالح')
  const { from, to } = monthBounds(y, m)
  if (todayJordan() <= to) throw new Error('لا يمكن إقفال الشهر قبل انتهائه')
  if (await isPeriodClosed(y, m)) throw new Error('هذا الشهر مقفل مسبقاً')

  const collected = await getCollectedByEmployee(from, to)
  const names = Object.fromEntries((await sql`SELECT id, name FROM employees`).map(e => [e.id, e.name]))
  const queries = [sql`INSERT INTO fin_periods (period_year, period_month, closed_by) VALUES (${y}, ${m}, ${actorUsername})`]
  const results = []
  for (const [empIdStr, col] of Object.entries(collected)) {
    const empId = parseInt(empIdStr)
    const amount = commissionFor(empId, col)
    results.push({ employeeId: empId, name: names[empId], collected: col, commission: amount })
    if (!(amount > 0)) continue
    const commId = await nextId('fin_commissions')
    const entry = await prepareEntry({
      date: to, description: `Commission ${m}/${y} — ${names[empId] || empId} — ${COMMISSION_RATE * 100}% of ${col} collected`,
      sourceType: 'commission_accrual', sourceId: commId, sourceRef: `COMM-${y}-${String(m).padStart(2, '0')}`, actor: actorUsername,
      lines: [
        { accountCode: COMMISSION_EXPENSE, debit: amount, description: `Commission ${names[empId] || empId} ${m}/${y}` },
        { accountCode: COMMISSIONS_PAYABLE, credit: amount, description: `Commission payable ${names[empId] || empId} ${m}/${y}` },
      ],
    })
    queries.push(...entry.queries, sql`
      INSERT INTO fin_commissions (id, employee_id, period_year, period_month, commission_type,
        gross_sale_amount, rate, commission_amount, adjustment_amount, final_amount, status, journal_entry_id, notes)
      VALUES (${commId}, ${empId}, ${y}, ${m}, 'monthly', ${col}, ${COMMISSION_RATE}, ${amount}, 0, ${amount}, 'pending', ${entry.id},
              ${`Target ${MONTHLY_TARGET_JOD} reached — ${COMMISSION_RATE * 100}% of collected`})
    `)
  }
  queries.push(auditQuery(actorUsername, 'admin', 'close_commission_month', 'period', y * 100 + m, null, { year: y, month: m, results }))
  await sql.transaction(queries)
  return { year: y, month: m, results }
}

// Undo a close (only while none of its commissions were paid): reverses the
// accruals and unlocks the month.
export async function reopenCommissionMonth(year, month, actorUsername) {
  const y = parseInt(year), m = parseInt(month)
  if (!(await isPeriodClosed(y, m))) throw new Error('هذا الشهر غير مقفل')
  const rows = await sql`SELECT * FROM fin_commissions WHERE period_year = ${y} AND period_month = ${m} AND NOT is_deleted`
  if (rows.some(r => r.status === 'paid')) throw new Error('تم صرف عمولات من هذا الشهر — لا يمكن إعادة فتحه')
  const reversals = await prepareReversals(rows.map(r => r.journal_entry_id), { date: todayJordan(), reason: `reopen ${m}/${y}`, actor: actorUsername })
  await sql.transaction([
    ...reversals,
    sql`UPDATE fin_commissions SET is_deleted = TRUE WHERE period_year = ${y} AND period_month = ${m} AND NOT is_deleted`,
    sql`DELETE FROM fin_periods WHERE period_year = ${y} AND period_month = ${m}`,
    auditQuery(actorUsername, 'admin', 'reopen_commission_month', 'period', y * 100 + m, null, { year: y, month: m }),
  ])
  return { year: y, month: m }
}

// Bonus (DR 5040 / CR 2020) or penalty (DR 2020 / CR 5040) for an employee.
export async function addCommissionAdjustment({ employeeId, year, month, amount, reason, type = 'adjustment' }, actorUsername) {
  const amt = money(amount)
  if (!employeeId) throw new Error('اختر الموظف')
  if (!(amt > 0)) throw new Error('المبلغ يجب أن يكون أكبر من صفر')
  const isPenalty = type === 'penalty'
  if (isPenalty && amt > await commissionBalance(employeeId)) throw new Error('الخصم أكبر من رصيد عمولات الموظف غير المصروفة')
  const today = todayJordan()
  const y = parseInt(year || today.slice(0, 4)), m = parseInt(month || today.slice(5, 7))
  const [emp] = await sql`SELECT name FROM employees WHERE id = ${employeeId}`
  const commId = await nextId('fin_commissions')
  const entry = await prepareEntry({
    date: today, description: `Commission ${type} — ${emp?.name || employeeId}${reason ? ' — ' + reason : ''}`,
    sourceType: 'commission_adj', sourceId: commId, actor: actorUsername,
    lines: isPenalty
      ? [{ accountCode: COMMISSIONS_PAYABLE, debit: amt, description: `Penalty ${emp?.name || ''}` },
         { accountCode: COMMISSION_EXPENSE, credit: amt, description: `Penalty ${emp?.name || ''}` }]
      : [{ accountCode: COMMISSION_EXPENSE, debit: amt, description: `Bonus ${emp?.name || ''}` },
         { accountCode: COMMISSIONS_PAYABLE, credit: amt, description: `Bonus ${emp?.name || ''}` }],
  })
  const signed = isPenalty ? -amt : amt
  await sql.transaction([
    ...entry.queries,
    sql`
      INSERT INTO fin_commissions (id, employee_id, period_year, period_month, commission_type,
        commission_amount, adjustment_amount, final_amount, adjustment_reason, notes, status, journal_entry_id)
      VALUES (${commId}, ${employeeId}, ${y}, ${m}, ${type}, 0, ${signed}, ${signed}, ${reason || null}, ${reason || null}, 'pending', ${entry.id})
    `,
    auditQuery(actorUsername, 'admin', 'commission_adjustment', 'commission', commId, null, { type, amount: signed, entry: entry.number }),
  ])
  const [c] = await sql`SELECT * FROM fin_commissions WHERE id = ${commId}`
  return c
}

// Pays out accrued commissions: DR 2020 commissions payable / CR cash, one entry
// per commission row.
export async function markCommissionsPaid(ids, paymentRef, actorUsername, { method = 'bank', date } = {}) {
  const rows = await sql`
    SELECT c.*, e.name AS employee_name FROM fin_commissions c JOIN employees e ON e.id = c.employee_id
    WHERE c.id = ANY(${ids.map(Number)}::int[]) AND NOT c.is_deleted AND c.status <> 'paid'
  `
  if (!rows.length) throw new Error('لا توجد عمولات غير مصروفة بهذه الأرقام')
  const payDate = dateOnly(date)
  const queries = []
  for (const c of rows) {
    const amt = money(c.final_amount)
    if (amt > 0) {
      const entry = await prepareEntry({
        date: payDate, description: `Commission paid — ${c.employee_name} ${c.period_month}/${c.period_year}${paymentRef ? ' — ref ' + paymentRef : ''}`,
        sourceType: 'commission_payment', sourceId: c.id, sourceRef: paymentRef || null, actor: actorUsername,
        lines: [
          { accountCode: COMMISSIONS_PAYABLE, debit: amt, description: `Commission paid ${c.employee_name}` },
          { accountCode: payAccount(method), credit: amt, description: `Commission paid ${c.employee_name}` },
        ],
      })
      queries.push(...entry.queries)
    }
    queries.push(sql`UPDATE fin_commissions SET status = 'paid', paid_at = now(), payment_reference = ${paymentRef || null} WHERE id = ${c.id}`)
  }
  queries.push(auditQuery(actorUsername, 'admin', 'commissions_paid', 'commission', null, null, { ids: rows.map(r => r.id), paymentRef }))
  await sql.transaction(queries)
}

// The policy is fixed in lib/commission-policy.js; the old rules table is history.
export async function getCommissionRules() { return [] }
export async function upsertCommissionRule() { throw new Error('سياسة العمولة ثابتة: 12% من المقبوض عند تحقيق 1000 دينار شهرياً') }
export async function deleteCommissionRule() { throw new Error('سياسة العمولة ثابتة') }

// ─── Withdrawals (employee commission payouts on request) ────────────────
export async function createWithdrawal({ employeeId, amount, reason }, actorUsername) {
  const amt = money(amount)
  if (!(amt > 0)) throw new Error('المبلغ يجب أن يكون أكبر من صفر')
  const wdNo = await nextSeq('fin_withdrawal_seq', 'WD', 5)
  const [wd] = await sql`
    INSERT INTO fin_withdrawals (withdrawal_number, employee_id, amount, currency, reason)
    VALUES (${wdNo}, ${employeeId}, ${amt}, ${BASE_CURRENCY}, ${reason || null}) RETURNING *
  `
  await writeFinAudit(actorUsername, 'admin', 'create_withdrawal', 'withdrawal', wd.id, null, { wdNo, amount: amt })
  return wd
}

export async function getWithdrawals({ employeeId = null, status = null, page = 1, limit = 50 } = {}) {
  const offset = (page - 1) * limit
  const rows = await sql`
    SELECT w.*, e.name AS employee_name, e.username AS employee_username
    FROM fin_withdrawals w JOIN employees e ON e.id = w.employee_id
    WHERE NOT w.is_deleted
      AND (${employeeId}::integer IS NULL OR w.employee_id = ${employeeId})
      AND (${status}::varchar     IS NULL OR w.status      = ${status})
    ORDER BY w.requested_at DESC LIMIT ${limit} OFFSET ${offset}
  `
  const [{ n }] = await sql`
    SELECT COUNT(*)::int AS n FROM fin_withdrawals
    WHERE NOT is_deleted
      AND (${employeeId}::integer IS NULL OR employee_id = ${employeeId})
      AND (${status}::varchar     IS NULL OR status      = ${status})
  `
  return { withdrawals: rows, total: n, pages: Math.ceil(n / limit) || 1, page }
}

// Paying a withdrawal settles commissions payable: DR 2020 / CR cash. The amount
// cannot exceed what the employee has earned and not yet received.
export async function updateWithdrawal(id, updates, actorUsername) {
  const [before] = await sql`SELECT * FROM fin_withdrawals WHERE id = ${id} AND NOT is_deleted`
  if (!before) throw new Error('Withdrawal not found')
  if (before.status === 'paid') throw new Error('هذا السحب مصروف مسبقاً')
  const queries = []
  if (updates.status === 'paid') {
    const amt = money(before.amount)
    const available = await commissionBalance(before.employee_id)
    if (amt > available + 0.0005) throw new Error(`المبلغ أكبر من رصيد عمولات الموظف المستحقة (${available})`)
    const entry = await prepareEntry({
      date: updates.paymentDate || todayJordan(), description: `Withdrawal paid ${before.withdrawal_number}`,
      sourceType: 'withdrawal', sourceId: id, sourceRef: before.withdrawal_number, actor: actorUsername,
      lines: [
        { accountCode: COMMISSIONS_PAYABLE, debit: amt, description: `Withdrawal ${before.withdrawal_number}` },
        { accountCode: payAccount(updates.paymentMethod || 'bank'), credit: amt, description: `Paid to employee #${before.employee_id}` },
      ],
    })
    queries.push(...entry.queries, sql`UPDATE fin_withdrawals SET journal_entry_id = ${entry.id} WHERE id = ${id}`)
  }
  queries.push(
    sql`
      UPDATE fin_withdrawals SET
        status           = ${updates.status},
        approved_by      = COALESCE(${updates.approvedBy ?? null}, approved_by),
        approval_notes   = COALESCE(${updates.approvalNotes ?? null}, approval_notes),
        approved_at      = CASE WHEN ${updates.status} = 'approved' THEN now() ELSE approved_at END,
        rejected_at      = CASE WHEN ${updates.status} = 'rejected' THEN now() ELSE rejected_at END,
        payment_date     = COALESCE(${updates.paymentDate ?? null}::date, payment_date),
        payment_method   = COALESCE(${updates.paymentMethod ?? null}, payment_method),
        reference_number = COALESCE(${updates.referenceNumber ?? null}, reference_number),
        updated_at       = now()
      WHERE id = ${id}
    `,
    auditQuery(actorUsername, 'admin', `withdrawal_${updates.status}`, 'withdrawal', id, { status: before.status }, { status: updates.status }),
  )
  await sql.transaction(queries)
  const [after] = await sql`SELECT * FROM fin_withdrawals WHERE id = ${id}`
  return after
}

export async function softDeleteWithdrawal(id, actorUsername) {
  const [wd] = await sql`SELECT * FROM fin_withdrawals WHERE id = ${id} AND NOT is_deleted`
  if (!wd) return
  const reversals = await prepareReversals([wd.journal_entry_id], { reason: `withdrawal ${wd.withdrawal_number} deleted`, actor: actorUsername })
  await sql.transaction([
    ...reversals,
    sql`UPDATE fin_withdrawals SET is_deleted = TRUE, deleted_at = now() WHERE id = ${id}`,
    auditQuery(actorUsername, 'admin', 'delete_withdrawal', 'withdrawal', id, { withdrawal_number: wd.withdrawal_number }, null),
  ])
}

// ─── Accounts & ledger ────────────────────────────────────────────────────
export async function getAccounts() {
  return await sql`SELECT * FROM fin_accounts WHERE NOT is_deleted ORDER BY code ASC`
}

export async function getJournalEntries({ dateFrom = null, dateTo = null, sourceType = null, page = 1, limit = 50 } = {}) {
  const offset = (page - 1) * limit
  const where = sql`
    NOT je.is_deleted
      AND (${dateFrom}::date IS NULL OR je.entry_date >= ${dateFrom}::date)
      AND (${dateTo}::date   IS NULL OR je.entry_date <= ${dateTo}::date)
      AND (${sourceType}::varchar IS NULL OR je.source_type = ${sourceType})
  `
  const rows = await sql`
    SELECT je.*,
      orig.entry_number AS reverses_entry,
      (SELECT r.entry_number FROM fin_journal_entries r WHERE r.reversal_of_id = je.id AND NOT r.is_deleted LIMIT 1) AS reversed_by,
      COALESCE(json_agg(json_build_object('code', fa.code, 'name', COALESCE(fa.name_ar, fa.name), 'debit', jl.debit, 'credit', jl.credit, 'desc', jl.description)
        ORDER BY jl.id) FILTER (WHERE jl.id IS NOT NULL), '[]') AS lines
    FROM fin_journal_entries je
    LEFT JOIN fin_journal_entries orig ON orig.id = je.reversal_of_id
    LEFT JOIN fin_journal_lines jl ON jl.entry_id = je.id
    LEFT JOIN fin_accounts fa ON fa.id = jl.account_id
    WHERE ${where}
    GROUP BY je.id, orig.entry_number ORDER BY je.entry_date DESC, je.id DESC
    LIMIT ${limit} OFFSET ${offset}
  `
  const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM fin_journal_entries je WHERE ${where}`
  return { entries: rows, total: n, pages: Math.ceil(n / limit) || 1, page }
}

// ─── Fiscal year ──────────────────────────────────────────────────────────
export function getFiscalYear(year) {
  const y = parseInt(year) || parseInt(todayJordan().slice(0, 4))
  if (y === 2026) return { year: 2026, start: '2026-08-01', end: '2026-12-31' }
  return { year: y, start: `${y}-01-01`, end: `${y}-12-31` }
}
export function currentFiscalYear() { return getFiscalYear(todayJordan().slice(0, 4)) }

// ─── Reports (all from the general ledger) ────────────────────────────────

// Income statement: every revenue / expense account's net movement in the period.
export async function getPLReport({ dateFrom, dateTo } = {}) {
  const fy = currentFiscalYear()
  const from = dateFrom || fy.start
  const to = dateTo || fy.end
  const rows = await sql`
    SELECT fa.code, COALESCE(fa.name_ar, fa.name) AS label, fa.type, fa.category,
      COALESCE(SUM(CASE WHEN fa.type = 'revenue' THEN jl.credit - jl.debit ELSE jl.debit - jl.credit END), 0)::numeric AS total,
      COUNT(DISTINCT je.id)::int AS cnt
    FROM fin_accounts fa
    JOIN fin_journal_lines jl ON jl.account_id = fa.id
    JOIN fin_journal_entries je ON je.id = jl.entry_id AND NOT je.is_deleted
     AND je.entry_date BETWEEN ${from}::date AND ${to}::date
    WHERE fa.type IN ('revenue', 'expense')
    GROUP BY fa.id ORDER BY fa.code
  `
  const lines = rows.map(r => ({ code: r.code, label: r.label, category: r.category, total: roundJod(pf(r.total)), cnt: r.cnt, type: r.type }))
    .filter(r => Math.abs(r.total) > 0.0005)
  const revenue = lines.filter(r => r.type === 'revenue')
  const expenses = lines.filter(r => r.type === 'expense')
  const grossRevenue = roundJod(revenue.filter(r => r.code !== CONTRA_REVENUE).reduce((s, r) => s + r.total, 0))
  const totalRev = roundJod(revenue.reduce((s, r) => s + r.total, 0))   // net of returns
  const totalExp = roundJod(expenses.reduce((s, r) => s + r.total, 0))
  const net = roundJod(totalRev - totalExp)
  return {
    period: { from, to },
    revenue, expenses,
    grossRevenue, salesReturns: roundJod(grossRevenue - totalRev),
    totalRevenue: totalRev, totalExpenses: totalExp,
    grossProfit: net, netProfit: net,
    grossMargin: totalRev > 0 ? (net / totalRev * 100).toFixed(1) : '0',
  }
}

// Cash flow (direct method) from the cash & bank accounts. Movements between two
// cash accounts net to zero and are left out.
export async function getCashFlowReport({ year, month, dateFrom, dateTo } = {}) {
  const today = todayJordan()
  const y = parseInt(year || today.slice(0, 4))
  const m = parseInt(month || today.slice(5, 7))
  const { from, to } = dateFrom && dateTo ? { from: dateFrom, to: dateTo } : monthBounds(y, m)
  const rows = await sql`
    SELECT je.id, je.entry_date::text AS date, je.entry_number AS ref, je.description AS desc, je.source_type,
      SUM(jl.debit - jl.credit)::numeric AS net
    FROM fin_journal_entries je
    JOIN fin_journal_lines jl ON jl.entry_id = je.id
    JOIN fin_accounts fa ON fa.id = jl.account_id AND fa.code = ANY(${CASH_ACCOUNTS})
    WHERE NOT je.is_deleted AND je.entry_date BETWEEN ${from}::date AND ${to}::date
    GROUP BY je.id ORDER BY je.entry_date, je.id
  `
  const [opening] = await sql`
    SELECT COALESCE(SUM(jl.debit - jl.credit), 0)::numeric AS bal
    FROM fin_journal_lines jl
    JOIN fin_journal_entries je ON je.id = jl.entry_id AND NOT je.is_deleted AND je.entry_date < ${from}::date
    JOIN fin_accounts fa ON fa.id = jl.account_id AND fa.code = ANY(${CASH_ACCOUNTS})
  `
  const activity = st => st === 'deposit' ? 'financing' : 'operating'
  const moves = rows.map(r => ({ date: r.date, ref: r.ref, desc: r.desc, source: r.source_type, activity: activity(r.source_type), net: roundJod(pf(r.net)) }))
    .filter(r => Math.abs(r.net) > 0.0005)
  const inflows = moves.filter(r => r.net > 0).map(r => ({ ...r, amount: r.net }))
  const outflows = moves.filter(r => r.net < 0).map(r => ({ ...r, amount: -r.net }))
  const totalIn = roundJod(inflows.reduce((s, r) => s + r.amount, 0))
  const totalOut = roundJod(outflows.reduce((s, r) => s + r.amount, 0))
  const sumBy = act => roundJod(moves.filter(r => r.activity === act).reduce((s, r) => s + r.net, 0))
  const openingCash = roundJod(pf(opening.bal))
  return {
    period: { year: y, month: m, from, to },
    inflows, outflows,
    totalInflows: totalIn, totalOutflows: totalOut,
    netCashFlow: roundJod(totalIn - totalOut),
    byActivity: { operating: sumBy('operating'), financing: sumBy('financing'), investing: 0 },
    openingCash, closingCash: roundJod(openingCash + totalIn - totalOut),
  }
}

export async function getAuditLog({ page = 1, limit = 50 } = {}) {
  const offset = (page - 1) * limit
  const rows = await sql`SELECT * FROM fin_audit_log ORDER BY created_at DESC LIMIT ${limit} OFFSET ${offset}`
  const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM fin_audit_log`
  return { logs: rows, total: n, pages: Math.ceil(n / limit) || 1, page }
}

export async function getEmployeesForFinance() {
  return await sql`SELECT id, name, username FROM employees WHERE deleted_at IS NULL ORDER BY name ASC`
}

// Per-account net balance from the ledger up to a date.
async function ledgerBalancesAsOf(asOf, types) {
  return await sql`
    SELECT fa.id, fa.code, COALESCE(fa.name_ar, fa.name) AS name, fa.type, fa.category,
      COALESCE(agg.dr, 0)::numeric AS total_debit, COALESCE(agg.cr, 0)::numeric AS total_credit
    FROM fin_accounts fa
    LEFT JOIN (
      SELECT jl.account_id, SUM(jl.debit) AS dr, SUM(jl.credit) AS cr
      FROM fin_journal_lines jl
      JOIN fin_journal_entries je ON je.id = jl.entry_id AND NOT je.is_deleted AND je.entry_date <= ${asOf}::date
      GROUP BY jl.account_id
    ) agg ON agg.account_id = fa.id
    WHERE NOT fa.is_deleted AND fa.type = ANY(${types})
    ORDER BY fa.code
  `
}

// Statement of financial position. Equity = contributed capital + retained
// earnings (prior years) + profit of the current fiscal year to date.
export async function getBalanceSheet({ asOfDate } = {}) {
  const date = asOfDate || todayJordan()
  const fyStart = getFiscalYear(date.slice(0, 4)).start
  const accounts = await ledgerBalancesAsOf(date, ['asset', 'liability', 'equity'])
  const prior = await ledgerPL('1900-01-01', new Date(new Date(fyStart + 'T00:00:00Z').getTime() - 86400000).toISOString().slice(0, 10))
  const current = await ledgerPL(fyStart, date)

  const balance = row => {
    const dr = pf(row.total_debit), cr = pf(row.total_credit)
    return roundJod(row.type === 'asset' ? dr - cr : cr - dr)
  }
  const pick = t => accounts.filter(a => a.type === t).map(a => ({ code: a.code, name: a.name, balance: balance(a), category: a.category }))
  const assets = pick('asset'), liabilities = pick('liability'), equity = pick('equity')
  const retainedEarnings = roundJod(prior.revenue - prior.expenses)
  const currentEarnings = roundJod(current.revenue - current.expenses)
  const totalAssets = roundJod(assets.reduce((s, a) => s + a.balance, 0))
  const totalLiabilities = roundJod(liabilities.reduce((s, a) => s + a.balance, 0))
  const totalEquity = roundJod(equity.reduce((s, a) => s + a.balance, 0) + retainedEarnings + currentEarnings)
  return {
    asOfDate: date,
    assets, liabilities, equity,
    totalAssets, totalLiabilities, totalEquity,
    retainedEarnings: roundJod(retainedEarnings + currentEarnings), // shown as one line in the UI
    priorRetainedEarnings: retainedEarnings,
    currentYearEarnings: currentEarnings,
    balanced: Math.abs(totalAssets - totalLiabilities - totalEquity) < 0.01,
  }
}

// Trial balance: debit / credit turnover per account in the period, plus the
// closing balance on the account's normal side.
export async function getTrialBalance({ dateFrom, dateTo } = {}) {
  const fy = currentFiscalYear()
  const from = dateFrom || '1900-01-01'
  const to = dateTo || todayJordan()
  const rows = await sql`
    SELECT fa.code, COALESCE(fa.name_ar, fa.name) AS name, fa.type, fa.category,
      COALESCE(agg.dr, 0)::numeric AS total_debit, COALESCE(agg.cr, 0)::numeric AS total_credit
    FROM fin_accounts fa
    LEFT JOIN (
      SELECT jl.account_id, SUM(jl.debit) AS dr, SUM(jl.credit) AS cr
      FROM fin_journal_lines jl
      JOIN fin_journal_entries je ON je.id = jl.entry_id AND NOT je.is_deleted
       AND je.entry_date BETWEEN ${from}::date AND ${to}::date
      GROUP BY jl.account_id
    ) agg ON agg.account_id = fa.id
    WHERE NOT fa.is_deleted
    ORDER BY fa.code
  `
  const accounts = rows.map(r => {
    const debit = roundJod(pf(r.total_debit)), credit = roundJod(pf(r.total_credit))
    const net = roundJod(debit - credit)
    return { code: r.code, name: r.name, type: r.type, category: r.category, debit, credit,
             balanceDebit: net > 0 ? net : 0, balanceCredit: net < 0 ? -net : 0 }
  })
  const totalDebit = roundJod(accounts.reduce((s, r) => s + r.debit, 0))
  const totalCredit = roundJod(accounts.reduce((s, r) => s + r.credit, 0))
  return {
    period: { from: dateFrom || fy.start, to },
    accounts, totalDebit, totalCredit,
    totalBalanceDebit: roundJod(accounts.reduce((s, r) => s + r.balanceDebit, 0)),
    totalBalanceCredit: roundJod(accounts.reduce((s, r) => s + r.balanceCredit, 0)),
    balanced: Math.abs(totalDebit - totalCredit) < 0.01,
  }
}

// General ledger — one account's movements with a running balance.
export async function getAccountStatement({ accountCode, dateFrom, dateTo } = {}) {
  const fy = currentFiscalYear()
  const from = dateFrom || fy.start
  const to = dateTo || todayJordan()
  const [account] = await sql`SELECT id, code, COALESCE(name_ar, name) AS name, type, category FROM fin_accounts WHERE code = ${accountCode} AND NOT is_deleted`
  if (!account) return null
  const isDebitNormal = ['asset', 'expense'].includes(account.type)
  const [ob] = await sql`
    SELECT COALESCE(SUM(jl.debit), 0)::numeric AS dr, COALESCE(SUM(jl.credit), 0)::numeric AS cr
    FROM fin_journal_lines jl
    JOIN fin_journal_entries je ON je.id = jl.entry_id AND NOT je.is_deleted AND je.entry_date < ${from}::date
    WHERE jl.account_id = ${account.id}
  `
  const openingBalance = roundJod(isDebitNormal ? pf(ob.dr) - pf(ob.cr) : pf(ob.cr) - pf(ob.dr))
  const lines = await sql`
    SELECT je.entry_date::text, je.entry_number,
      COALESCE(jl.description, je.description, '') AS description, je.source_type,
      jl.debit::numeric AS debit, jl.credit::numeric AS credit
    FROM fin_journal_lines jl
    JOIN fin_journal_entries je ON je.id = jl.entry_id AND NOT je.is_deleted
     AND je.entry_date BETWEEN ${from}::date AND ${to}::date
    WHERE jl.account_id = ${account.id}
    ORDER BY je.entry_date ASC, je.id ASC, jl.id ASC
  `
  let running = openingBalance
  const rows = lines.map(l => {
    const dr = pf(l.debit), cr = pf(l.credit)
    running = roundJod(running + (isDebitNormal ? dr - cr : cr - dr))
    return { ...l, debit: dr, credit: cr, running_balance: running }
  })
  return { account, dateFrom: from, dateTo: to, openingBalance, closingBalance: running, rows }
}

// ─── Integrity ────────────────────────────────────────────────────────────

// Recomputes the cached fin_accounts.balance from the ledger.
export async function rebuildAccountBalances() {
  await sql`
    UPDATE fin_accounts a SET balance = COALESCE((
      SELECT SUM(CASE WHEN a.type IN ('asset','expense') THEN jl.debit - jl.credit ELSE jl.credit - jl.debit END)
      FROM fin_journal_lines jl JOIN fin_journal_entries je ON je.id = jl.entry_id AND NOT je.is_deleted
      WHERE jl.account_id = a.id), 0)
  `
  const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM fin_accounts`
  return { accountsUpdated: n }
}

// Self-check used by the ledger screen: every entry balanced and complete, every
// sale/expense posted, cached balances equal to the ledger, sale totals equal to
// their receivable movements.
export async function checkLedgerIntegrity() {
  const [unbalanced, empty, drift, unpostedSales, unpostedExpenses, arMismatch] = await Promise.all([
    sql`SELECT je.entry_number, SUM(jl.debit)::numeric AS dr, SUM(jl.credit)::numeric AS cr
        FROM fin_journal_entries je JOIN fin_journal_lines jl ON jl.entry_id = je.id
        WHERE NOT je.is_deleted GROUP BY je.id HAVING ABS(SUM(jl.debit) - SUM(jl.credit)) > 0.0005`,
    sql`SELECT entry_number FROM fin_journal_entries je WHERE NOT is_deleted
        AND NOT EXISTS (SELECT 1 FROM fin_journal_lines WHERE entry_id = je.id)`,
    sql`SELECT a.code, a.balance::numeric AS cached, COALESCE((
          SELECT SUM(CASE WHEN a.type IN ('asset','expense') THEN jl.debit - jl.credit ELSE jl.credit - jl.debit END)
          FROM fin_journal_lines jl JOIN fin_journal_entries je ON je.id = jl.entry_id AND NOT je.is_deleted
          WHERE jl.account_id = a.id), 0)::numeric AS ledger
        FROM fin_accounts a`,
    sql`SELECT invoice_number FROM fin_sales WHERE NOT is_deleted AND journal_entry_id IS NULL`,
    sql`SELECT expense_number FROM fin_expenses WHERE NOT is_deleted AND approval_status = 'approved' AND journal_entry_id IS NULL`,
    sql`
      SELECT
        (SELECT COALESCE(SUM(total - amount_paid - COALESCE(written_off_amount,0)), 0) FROM fin_sales WHERE NOT is_deleted)::numeric AS subledger,
        (SELECT COALESCE(SUM(jl.debit - jl.credit), 0) FROM fin_journal_lines jl
           JOIN fin_journal_entries je ON je.id = jl.entry_id AND NOT je.is_deleted
           JOIN fin_accounts fa ON fa.id = jl.account_id AND fa.code = ${AR})::numeric AS ledger
    `,
  ])
  const drifted = drift.filter(d => Math.abs(pf(d.cached) - pf(d.ledger)) > 0.0005)
  const ar = arMismatch[0]
  const issues = [
    ...unbalanced.map(u => `قيد غير متوازن ${u.entry_number}: مدين ${u.dr} / دائن ${u.cr}`),
    ...empty.map(e => `قيد بدون أسطر ${e.entry_number}`),
    ...drifted.map(d => `رصيد الحساب ${d.code} المخزّن ${d.cached} ≠ الدفتر ${d.ledger}`),
    ...unpostedSales.map(s => `بيعة بدون قيد ${s.invoice_number}`),
    ...unpostedExpenses.map(e => `مصروف معتمد بدون قيد ${e.expense_number}`),
    ...(Math.abs(pf(ar.subledger) - pf(ar.ledger)) > 0.0005 ? [`الذمم المدينة: كشف المبيعات ${ar.subledger} ≠ الدفتر ${ar.ledger}`] : []),
  ]
  return { ok: issues.length === 0, issues }
}
