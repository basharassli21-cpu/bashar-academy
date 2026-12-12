// lib/sale-finance.js — carries an approved CRM sale record into the finance module.
// Imports carry their .js extension so scripts/ can load this file with plain Node too.

import { createSale } from './finance-db.js'
import { resolveSaleAmounts, toDateOnlyString } from './sales-db.js'

const PAYMENT_METHOD = { bank_transfer: 'bank', cash: 'cash', cliq: 'cliq', other: 'manual' }
const PACKAGE_NAME = {
  elite: 'Elite — الباقة الكاملة',
  professional: 'Professional — الباقة المتوسطة',
  starter: 'Starter — باقة التنفيذ',
  aifilm: 'دورة صناعة الأفلام بالذكاء الاصطناعي',
}

// Creates the finance sale (invoice + journal entry + receipt) for an approved
// row of sale_records. amount_paid is the sale price; deposit, when given and
// smaller, is what was actually collected so far (the rest becomes a receivable
// that is collected later from the finance screen).
// Idempotent: a CRM sale is posted at most once (fin_sales.crm_sale_id is unique).
export async function recordSaleInFinance(sale, actorUsername) {
  if (sale.sale_status === 'cancelled') return null
  const amounts = resolveSaleAmounts({ amountPaid: sale.amount_paid, deposit: sale.deposit })
  const total = amounts.amountPaid || 0
  if (!(total > 0)) return null
  const deposit = amounts.deposit || 0
  const collected = sale.sale_status === 'paid' || deposit >= total ? total : deposit

  try {
    return await createSale({
      customerName:  sale.student_name.trim(),
      customerPhone: sale.student_phone_normalized,
      employeeId:    sale.employee_id,
      productType:   'course',
      productName:   PACKAGE_NAME[sale.package_name] || sale.package_name,
      total,
      amountPaid:    collected,
      paymentStatus: collected >= total ? 'paid' : collected > 0 ? 'partial' : 'pending',
      paymentMethod: PAYMENT_METHOD[sale.payment_method] || 'bank',
      source:        'crm',
      notes:         sale.notes || null,
      saleDate:      toDateOnlyString(sale.sale_date) || undefined,
      crmSaleId:     sale.id,
    }, actorUsername)
  } catch (e) {
    if (/fin_sales_crm_sale_uniq/.test(e.message)) return null // already posted
    throw e
  }
}
