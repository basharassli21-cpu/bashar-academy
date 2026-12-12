// scripts/migrate-finance-v3-reset.js — finance rebuild (2026-12): reset + schema v3.
//
// Owner-approved (2026-12-12): wipe every finance transaction and start from zero
// balances; keep the chart of accounts; CRM sale_records are NOT touched.
// A full JSON backup must exist first (scripts/backups/finance-full-before-reset-*.json).
//
//   node --env-file=.env.local scripts/migrate-finance-v3-reset.js            → dry run (counts only)
//   node --env-file=.env.local scripts/migrate-finance-v3-reset.js --confirm  → reset + migrate
//
// fin_audit_log is kept (it is the history of what was done) and gets a reset row.

import { neon } from '@neondatabase/serverless'
import fs from 'fs'
import path from 'path'

const sql = neon(process.env.DATABASE_URL || process.env.POSTGRES_URL)
const confirm = process.argv.includes('--confirm')

const backups = fs.readdirSync(path.join(process.cwd(), 'scripts', 'backups'))
  .filter(f => f.startsWith('finance-full-before-reset-'))
if (!backups.length) { console.error('No finance backup found in scripts/backups — aborting.'); process.exit(1) }
console.log('Backup present:', backups.join(', '))

const TX_TABLES = ['fin_payments', 'fin_commissions', 'fin_sales', 'fin_expenses', 'fin_deposits', 'fin_withdrawals', 'fin_journal_lines', 'fin_journal_entries']
for (const t of TX_TABLES) {
  const [{ n }] = await sql.query(`SELECT COUNT(*)::int AS n FROM ${t}`)
  console.log(`${t}: ${n} rows → ${confirm ? 'delete' : 'would delete'}`)
}
if (!confirm) { console.log('\nDry run only. Re-run with --confirm to reset.'); process.exit(0) }

// Money columns → NUMERIC(15,3): the dinar has three decimals (fils).
const MONEY = {
  fin_accounts: ['balance'],
  fin_commissions: ['adjustment_amount', 'commission_amount', 'final_amount', 'gross_sale_amount'],
  fin_expenses: ['amount', 'tax_amount', 'total_amount'],
  fin_journal_lines: ['debit', 'credit'],
  fin_payments: ['amount'],
  fin_sales: ['amount_paid', 'discount_amount', 'gateway_fee', 'refund_amount', 'subtotal', 'tax_amount', 'total'],
  fin_withdrawals: ['amount'],
}

const statements = [
  // 1. Wipe transactions (children first).
  `DELETE FROM fin_payments`,
  `DELETE FROM fin_commissions`,
  `DELETE FROM fin_sales`,
  `DELETE FROM fin_expenses`,
  `DELETE FROM fin_deposits`,
  `DELETE FROM fin_withdrawals`,
  `DELETE FROM fin_journal_lines`,
  `DELETE FROM fin_journal_entries`,
  `UPDATE fin_accounts SET balance = 0`,

  // 2. Fresh numbering.
  ...['fin_invoice_seq', 'fin_expense_seq', 'fin_payment_seq', 'fin_withdrawal_seq', 'fin_journal_seq', 'fin_deposit_seq']
    .map(s => `ALTER SEQUENCE ${s} RESTART WITH 1`),

  // 3. Precision and base currency.
  ...Object.entries(MONEY).flatMap(([t, cols]) => cols.map(c => `ALTER TABLE ${t} ALTER COLUMN ${c} TYPE NUMERIC(15,3)`)),
  `ALTER TABLE fin_commissions ALTER COLUMN rate TYPE NUMERIC(8,4)`,
  ...['fin_accounts', 'fin_expenses', 'fin_payments', 'fin_sales', 'fin_withdrawals']
    .map(t => `ALTER TABLE ${t} ALTER COLUMN currency SET DEFAULT 'JOD'`),
  `UPDATE fin_accounts SET currency = 'JOD'`,
  `UPDATE fin_accounts SET name_ar = 'بنك الفان', category = 'Current Assets' WHERE code = '1011'`,

  // 4. Schema v3.
  `ALTER TABLE fin_sales ADD COLUMN IF NOT EXISTS written_off_amount NUMERIC(15,3) NOT NULL DEFAULT 0`,
  `ALTER TABLE fin_sales ADD COLUMN IF NOT EXISTS crm_sale_id INTEGER`,
  `CREATE UNIQUE INDEX IF NOT EXISTS fin_sales_crm_sale_uniq ON fin_sales (crm_sale_id) WHERE crm_sale_id IS NOT NULL AND NOT is_deleted`,
  `ALTER TABLE fin_payments ADD COLUMN IF NOT EXISTS journal_entry_id INTEGER REFERENCES fin_journal_entries(id)`,
  `CREATE INDEX IF NOT EXISTS fin_payments_sale_idx ON fin_payments (sale_id)`,
  `CREATE INDEX IF NOT EXISTS fin_payments_date_idx ON fin_payments (payment_date)`,
  `ALTER TABLE fin_commissions ADD COLUMN IF NOT EXISTS journal_entry_id INTEGER REFERENCES fin_journal_entries(id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS fin_commissions_monthly_uniq ON fin_commissions (employee_id, period_year, period_month) WHERE commission_type = 'monthly' AND NOT is_deleted`,
  `ALTER TABLE fin_withdrawals ADD COLUMN IF NOT EXISTS journal_entry_id INTEGER REFERENCES fin_journal_entries(id)`,
  `ALTER TABLE fin_withdrawals ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ`,
  `ALTER TABLE fin_deposits ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE`,
  `ALTER TABLE fin_deposits ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ`,
  `CREATE TABLE IF NOT EXISTS fin_periods (
     period_year  INTEGER NOT NULL,
     period_month INTEGER NOT NULL CHECK (period_month BETWEEN 1 AND 12),
     closed_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
     closed_by    TEXT,
     PRIMARY KEY (period_year, period_month)
   )`,
  `CREATE INDEX IF NOT EXISTS fin_journal_lines_entry_idx ON fin_journal_lines (entry_id)`,
  `CREATE INDEX IF NOT EXISTS fin_journal_entries_date_idx ON fin_journal_entries (entry_date)`,
  // Ledger rules enforced by the database itself.
  `ALTER TABLE fin_journal_lines DROP CONSTRAINT IF EXISTS fin_journal_lines_one_side`,
  `ALTER TABLE fin_journal_lines ADD CONSTRAINT fin_journal_lines_one_side
     CHECK (debit >= 0 AND credit >= 0 AND NOT (debit > 0 AND credit > 0) AND (debit > 0 OR credit > 0))`,

  // 5. Commission policy (the code holds it; the rule row documents it).
  `UPDATE fin_commission_rules SET is_active = FALSE`,
  `INSERT INTO fin_commission_rules (employee_id, applies_to, rule_type, rate, monthly_bonus_threshold, is_active, effective_from, notes)
   VALUES (NULL, 'all', 'monthly_threshold', 0.12, 1000, TRUE, '2026-12-01',
           '12% of the whole month''s collected money once collected >= 1000 JOD; below that 0. Excludes the owner account (employee 28).')`,

  // 6. Audit.
  `INSERT INTO fin_audit_log (actor_username, actor_role, action, entity_type, after_state)
   VALUES ('system', 'admin', 'finance_reset_v3', 'system',
           '{"note":"All finance transactions wiped by owner decision 2026-12-12; balances start at zero; backup kept locally."}'::jsonb)`,
]

await sql.transaction(statements.map(s => sql.query(s)))
console.log(`\nDone: ${statements.length} statements in one transaction.`)

for (const t of TX_TABLES) {
  const [{ n }] = await sql.query(`SELECT COUNT(*)::int AS n FROM ${t}`)
  console.log(`${t}: ${n}`)
}
const [{ s }] = await sql`SELECT COALESCE(SUM(ABS(balance)),0)::numeric AS s FROM fin_accounts`
console.log('Sum of |account balances|:', s)
