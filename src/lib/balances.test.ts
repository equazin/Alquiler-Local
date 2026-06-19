import { describe, expect, it } from 'vitest'
import { carryoverBefore, computeBalancesByBusiness } from './balances'
import type { BusinessCharge, MonthlyPeriod, Payment } from '@/types/database'

const periods = [
  { id: 'p1', year: 2026, month: 1 },
  { id: 'p2', year: 2026, month: 2 },
] as MonthlyPeriod[]
const charges = [
  { period_id: 'p1', business_id: 'b1', total_due: 100 },
  { period_id: 'p2', business_id: 'b1', total_due: 120 },
] as BusinessCharge[]

describe('balances', () => {
  it('arrastra deuda y saldo a favor en orden cronológico', () => {
    const payments = [
      { period_id: 'p1', business_id: 'b1', amount: 80 },
      { period_id: 'p2', business_id: 'b1', amount: 150 },
    ] as Payment[]
    expect(computeBalancesByBusiness('b1', periods, charges, payments).map((item) => item.cumulativeBalance)).toEqual([-20, 10])
    expect(carryoverBefore('b1', periods[1], periods, charges, payments)).toBe(-20)
  })
})
