import { requireAuth } from '../../../lib/auth'
import { getEmployeeByUsername, getDashboardStats, getTargetSnapshot } from '../../../lib/sales-db'

async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end()
  if (req.user.role !== 'employee') return res.status(403).json({ error: 'غير مسموح' })

  const employee = await getEmployeeByUsername(req.user.username)
  if (!employee) return res.status(404).json({ error: 'الموظف غير موجود' })

  const [stats, snapshot] = await Promise.all([getDashboardStats(employee.id), getTargetSnapshot()])
  // Target = 1,000 JOD of money collected this month (see lib/commission-policy.js).
  return res.status(200).json({ stats, employee: { name: employee.name, ...snapshot(employee.id) } })
}

export default requireAuth(handler)
