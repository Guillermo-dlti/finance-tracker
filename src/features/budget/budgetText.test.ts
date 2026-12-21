import { describe, expect, it } from 'vitest'
import type { BudgetTicket, FixedItem } from '../../lib/budget'
import { budgetHero, budgetWarning, fixedStatus } from './budgetText'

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

const fixed = (partial: Partial<FixedItem>): FixedItem => ({
  categoryId: 'cat-fixed',
  plannedCents: 50_000,
  spentCents: 0,
  refundedCents: 0,
  costCents: 0,
  pendingCents: 50_000,
  missedCents: 0,
  reservedCents: 50_000,
  ...partial,
})

describe('fixedStatus', () => {
  it('is charged once nothing is left to pay', () => {
    expect(fixedStatus(fixed({ spentCents: 50_000, costCents: 50_000, pendingCents: 0 }))).toBe('Ya cargado')
  })

  it('says when it was charged and refunded', () => {
    expect(
      fixedStatus(fixed({ spentCents: 50_000, refundedCents: 50_000, pendingCents: 0, reservedCents: 0 })),
    ).toBe('Cargado y reembolsado')
  })

  it('is still to charge, with how much when it goes halfway', () => {
    expect(fixedStatus(fixed({}))).toBe('Por cargar')
    expect(clean(fixedStatus(fixed({ spentCents: 20_000, costCents: 20_000, pendingCents: 30_000 })))).toBe(
      'Por cargar · $200.00 de $500.00',
    )
  })

  it('in a past month, what was not charged says so', () => {
    const missed = { pendingCents: 0, reservedCents: 0, missedCents: 50_000 }
    expect(fixedStatus(fixed(missed))).toBe('No se cargó')
    expect(
      clean(fixedStatus(fixed({ ...missed, spentCents: 20_000, costCents: 20_000, reservedCents: 20_000, missedCents: 30_000 }))),
    ).toBe('Se cargó $200.00 de $500.00')
  })

  it('in a past month, charged and refunded stay the same', () => {
    expect(fixedStatus(fixed({ spentCents: 50_000, costCents: 50_000, pendingCents: 0 }))).toBe('Ya cargado')
    expect(
      fixedStatus(fixed({ spentCents: 50_000, refundedCents: 50_000, pendingCents: 0, reservedCents: 0 })),
    ).toBe('Cargado y reembolsado')
  })

  it('says when there is no planned amount', () => {
    expect(fixedStatus(fixed({ plannedCents: 0, spentCents: 9_000, pendingCents: 0 }))).toBe('Sin monto planeado')
  })
})

describe('budgetHero', () => {
  const ticket = (partial: Partial<BudgetTicket>) =>
    ({ overCents: 0, leftCents: 0, perDayCents: 0, daysLeft: 10, ...partial }) as BudgetTicket

  it('shows what is left and per day', () => {
    const hero = budgetHero(ticket({ leftCents: 30_000, perDayCents: 1_500, daysLeft: 20 }))
    expect(hero.label).toBe('Te quedan')
    expect(clean(hero.detail)).toBe('$15.00 por día · 20 días restantes')
  })

  it('is red only when cost passed the budget', () => {
    expect(budgetHero(ticket({ overCents: 2_000, leftCents: -5_000 }))).toEqual({
      label: 'Te pasaste por',
      amountCents: 2_000,
      over: true,
      detail: null,
    })
    expect(budgetHero(ticket({ leftCents: -3_000 })).label).toBe('Con los fijos por pagar te faltan')
  })
})
