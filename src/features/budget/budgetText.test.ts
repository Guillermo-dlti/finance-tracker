import { describe, expect, it } from 'vitest'
import { budgetWarning } from './budgetText'

// Intl may use a narrow no-break space; compare without it.
const clean = (s: string | null) => s?.replace(/\s/g, ' ') ?? null

describe('budgetWarning', () => {
  it('says nothing below 80 %', () => {
    expect(budgetWarning(7_999, 10_000)).toBeNull()
  })

  it('warns from 80 %', () => {
    expect(clean(budgetWarning(8_500, 10_000))).toBe('Llevas el 85 %.')
  })

  it('warns at exactly 100 %', () => {
    expect(clean(budgetWarning(10_000, 10_000))).toBe('Llegaste al 100 %: ya no queda nada.')
  })

  it('says by how much it was passed', () => {
    expect(clean(budgetWarning(12_550, 10_000))).toBe('Te pasaste por $25.50.')
  })
})
