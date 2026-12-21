import { describe, expect, it } from 'vitest'
import { oldestMonth } from './totals'

describe('oldestMonth', () => {
  it('is null without movements', () => {
    expect(oldestMonth(null, null)).toBeNull()
  })

  it('takes the month of the oldest date', () => {
    expect(oldestMonth('2026-03-14', null)).toBe('2026-03')
  })

  it('takes an earlier budget month (a refund counted for the month before)', () => {
    expect(oldestMonth('2026-03-02', '2026-02-01')).toBe('2026-02')
  })

  it('keeps the date month when the budget month is later', () => {
    expect(oldestMonth('2025-12-29', '2026-01-01')).toBe('2025-12')
  })
})
