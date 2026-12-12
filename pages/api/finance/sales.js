import { requireAuth } from '../../../lib/auth'
import {
  createSale, getSales, getSaleById, updateSale, softDeleteSale, getEmployeesForFinance,
  recordSalePayment, refundSale, writeOffSaleBalance,
} from '../../../lib/finance-db'

async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      if (req.query.employees) return res.status(200).json({ employees: await getEmployeesForFinance() })
      if (req.query.id) {
        const sale = await getSaleById(parseInt(req.query.id))
        return sale ? res.status(200).json({ sale }) : res.status(404).json({ error: 'Sale not found' })
      }
      const { search, status, employeeId, dateFrom, dateTo, productType, page, limit } = req.query
      const data = await getSales({ search, status, employeeId, dateFrom, dateTo, productType,
        page: parseInt(page) || 1, limit: Math.min(parseInt(limit) || 50, 200) })
      return res.status(200).json(data)
    }

    if (req.method === 'POST') {
      const data = req.body || {}
      if (!data.total && !data.subtotal) return res.status(400).json({ error: 'total is required' })
      const sale = await createSale(data, req.user.username)
      return res.status(201).json({ sale })
    }

    // PATCH: { id, action?: 'payment' | 'refund' | 'writeoff', ...fields }
    // Without an action only descriptive fields change; money moves only through
    // the three actions, each of which posts its own journal entry.
    if (req.method === 'PATCH') {
      const { id, action, ...body } = req.body || {}
      if (!id) return res.status(400).json({ error: 'missing id' })
      const sid = parseInt(id)
      const actor = req.user.username
      let sale
      if (action === 'payment')       sale = await recordSalePayment(sid, body, actor)
      else if (action === 'refund')   sale = await refundSale(sid, body, actor)
      else if (action === 'writeoff') sale = await writeOffSaleBalance(sid, body, actor)
      else                            sale = await updateSale(sid, body, actor)
      return res.status(200).json({ sale })
    }

    if (req.method === 'DELETE') {
      const id = req.body?.id || req.query.id
      if (!id) return res.status(400).json({ error: 'missing id' })
      await softDeleteSale(parseInt(id), req.user.username)
      return res.status(200).json({ success: true })
    }

    return res.status(405).end()
  } catch (e) {
    console.error('[finance/sales]', e.message)
    return res.status(400).json({ error: e.message })
  }
}

export default requireAuth(handler, 'admin')
