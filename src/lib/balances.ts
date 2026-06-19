import type { BusinessCharge, MonthlyPeriod, Payment } from '@/types/database'

export interface PeriodBalance {
  periodId: string
  year: number
  month: number
  due: number
  paid: number
  netBalance: number  // paid - due (positivo = pagó de más)
  cumulativeBalance: number  // suma de netBalance hasta este período inclusive
}

/**
 * Calcula el balance acumulado por negocio a lo largo de todos los períodos.
 * Períodos se procesan del más viejo al más nuevo.
 */
export function computeBalancesByBusiness(
  businessId: string,
  periods: MonthlyPeriod[],
  charges: BusinessCharge[],
  payments: Payment[],
): PeriodBalance[] {
  const sorted = [...periods].sort((a, b) =>
    a.year === b.year ? a.month - b.month : a.year - b.year,
  )
  let running = 0
  return sorted.map((p) => {
    const charge = charges.find((c) => c.period_id === p.id && c.business_id === businessId)
    const due = Number(charge?.total_due ?? 0)
    const paid = payments
      .filter((pay) => pay.period_id === p.id && pay.business_id === businessId)
      .reduce((acc, pay) => acc + Number(pay.amount), 0)
    const net = paid - due
    running += net
    return {
      periodId: p.id,
      year: p.year,
      month: p.month,
      due,
      paid,
      netBalance: net,
      cumulativeBalance: running,
    }
  })
}

/**
 * Devuelve el saldo arrastrado HASTA (no incluyendo) un período dado.
 * Positivo = saldo a favor. Negativo = deuda arrastrada.
 */
export function carryoverBefore(
  businessId: string,
  targetPeriod: MonthlyPeriod,
  periods: MonthlyPeriod[],
  charges: BusinessCharge[],
  payments: Payment[],
): number {
  const previous = periods.filter(
    (p) =>
      p.year < targetPeriod.year ||
      (p.year === targetPeriod.year && p.month < targetPeriod.month),
  )
  if (!previous.length) return 0
  const balances = computeBalancesByBusiness(businessId, previous, charges, payments)
  return balances.length ? balances[balances.length - 1].cumulativeBalance : 0
}

/**
 * Saldo acumulado FINAL por negocio (incluyendo todos los períodos).
 */
export function finalAccumulated(
  businessId: string,
  periods: MonthlyPeriod[],
  charges: BusinessCharge[],
  payments: Payment[],
): number {
  const balances = computeBalancesByBusiness(businessId, periods, charges, payments)
  return balances.length ? balances[balances.length - 1].cumulativeBalance : 0
}
