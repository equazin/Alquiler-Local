import { describe, expect, it } from 'vitest'
import { calcStatus } from './StatusBadge'

describe('calcStatus', () => {
  it('distingue pago completo y parcial', () => {
    expect(calcStatus(100, 100)).toBe('paid')
    expect(calcStatus(100, 50)).toBe('partial')
  })

  it('mantiene pendiente sin considerar fechas', () => {
    expect(calcStatus(100, 0)).toBe('unpaid')
  })
})
