import { requireAuth } from '../../../lib/auth'
import {
  getCommissions, getCommissionPolicy, addCommissionAdjustment, markCommissionsPaid,
  closeCommissionMonth, reopenCommissionMonth,
} from '../../../lib/finance-db'

// Commission policy is fixed (lib/commission-policy.js): 12% of the month's
// collected money once it reaches 1,000 JOD, accrued at month-end close.
async function handler(req, res) {
  try {
    if (req.query.rules === '1' && req.method === 'GET') {
      return res.status(200).json({ rules: [], policy: getCommissionPolicy() })
    }

    if (req.method === 'GET') {
      const { employeeId, year, month, status } = req.query
      return res.status(200).json(await getCommissions({ employeeId, year, month, status }))
    }

    if (req.method === 'POST') {
      const body = req.body || {}
      const actor = req.user.username
      if (body.action === 'close')  return res.status(200).json(await closeCommissionMonth(body.year, body.month, actor))
      if (body.action === 'reopen') return res.status(200).json(await reopenCommissionMonth(body.year, body.month, actor))
      if (body.markPaid || body.action === 'pay') {
        if (!body.ids?.length) return res.status(400).json({ error: 'ids required' })
        await markCommissionsPaid(body.ids, body.paymentRef, actor, { method: body.method, date: body.date })
        return res.status(200).json({ success: true })
      }
      const c = await addCommissionAdjustment(body, actor)
      return res.status(201).json({ commission: c })
    }

    return res.status(405).end()
  } catch (e) {
    console.error('[finance/commissions]', e.message)
    return res.status(400).json({ error: e.message })
  }
}

export default requireAuth(handler, 'admin')
