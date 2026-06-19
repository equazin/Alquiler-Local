import { describe, expect, it } from 'vitest'
import { calcStatus } from './StatusBadge'

describe('calcStatus', () => {
  it('distingue pago completo y parcial', () => {
    expect(calcStatus(100, 100, 5, 2099, 1)).toBe('paid')
    expect(calcStatus(100, 50, 5, 2099, 1)).toBe('partial')
  })

  it('marca como vencido un período pasado', () => {
    expect(calcStatus(100, 0, 5, 2024, 1)).toBe('overdue')
  })
})
