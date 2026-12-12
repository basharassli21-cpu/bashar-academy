// lib/commission-policy.js — the sales target and commission policy, in one place.
//
// Owner decision (2026-12): every sales employee has the same monthly target of
// 1,000 JOD of money actually COLLECTED (receipts minus refunds, by the date the
// money came in — not the number of sales, not the booked sale value).
// An employee who reaches the target earns 12% of everything they collected that
// month; below the target they earn nothing. The owner's own CRM account is not a
// sales employee and has no target or commission.

export const MONTHLY_TARGET_JOD = 1000
export const COMMISSION_RATE    = 0.12
export const EXCLUDED_EMPLOYEE_IDS = [28] // «Bashar Alasali» — the owner's CRM account

export function hasSalesTarget(employeeId) {
  return !EXCLUDED_EMPLOYEE_IDS.includes(Number(employeeId))
}

export function targetFor(employeeId) {
  return hasSalesTarget(employeeId) ? MONTHLY_TARGET_JOD : 0
}

// JOD has three decimals (fils).
export function roundJod(n) {
  return Math.round((Number(n) || 0) * 1000) / 1000
}

// Commission for one month, from what the employee collected in that month.
export function commissionFor(employeeId, collected) {
  if (!hasSalesTarget(employeeId)) return 0
  return collected >= MONTHLY_TARGET_JOD ? roundJod(collected * COMMISSION_RATE) : 0
}

export function targetProgress(employeeId, collected) {
  const t = targetFor(employeeId)
  return t > 0 ? Math.min(Math.round((collected / t) * 100), 100) : 0
}
