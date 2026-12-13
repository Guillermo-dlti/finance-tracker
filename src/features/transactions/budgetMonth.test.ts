import { describe, expect, it } from 'vitest'
import { budgetMonthFromDb, monthLabel, resolveBudgetMonth } from './budgetMonth'

describe('resolveBudgetMonth', () => {
  it('stores null when the choice is the automatic month', () => {
    expect(resolveBudgetMonth('2026-12-29', false, '2027-01')).toBeNull()
    expect(resolveBudgetMonth('2026-12-10', false, null)).toBeNull()
  })

  it('stores the first day of a month chosen by hand', () => {
    expect(resolveBudgetMonth('2026-12-29', false, '2026-12')).toBe('2026-12-01')
    expect(resolveBudgetMonth('2027-01-02', true, '2026-12')).toBe('2026-12-01')
  })

  it('falls back to automatic when the date changed and the choice is no longer an option', () => {
    expect(resolveBudgetMonth('2027-03-10', false, '2026-12')).toBeNull()
  })
})

describe('budgetMonthFromDb / monthLabel', () => {
  it('converts and names months', () => {
    expect(budgetMonthFromDb('2027-01-01')).toBe('2027-01')
    expect(budgetMonthFromDb(null)).toBeNull()
    expect(monthLabel('2027-01')).toBe('enero')
  })
})
