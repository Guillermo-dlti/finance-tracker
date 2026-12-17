import { describe, expect, it } from 'vitest'
import type { BudgetTicket } from '../../lib/budget'
import { accountSummary, cardText, homeHero, paymentDate, recentLabel } from './homeText'

const clean = (s: string | null | undefined) => s?.replace(/\s/g, ' ') ?? null

function ticket(partial: Partial<BudgetTicket>): BudgetTicket {
  return { overCents: 0, leftCents: 0, perDayCents: 0, daysLeft: 10, ...partial } as BudgetTicket
}

describe('homeHero', () => {
  it('shows what is left and per day', () => {
    const hero = homeHero(ticket({ leftCents: 30_000, perDayCents: 1_500, daysLeft: 20 }), '2026-12')
    expect(hero.label).toBe('Diciembre · te quedan')
    expect(hero.amountCents).toBe(30_000)
    expect(hero.over).toBe(false)
    expect(clean(hero.detail)).toBe('$15.00 por día · 20 días restantes')
  })

  it('says last day', () => {
    const hero = homeHero(ticket({ leftCents: 500, perDayCents: 500, daysLeft: 1 }), '2026-12')
    expect(clean(hero.detail)).toBe('$5.00 por día · último día')
  })

  it('has no daily amount when nothing is left', () => {
    expect(homeHero(ticket({ leftCents: 0 }), '2026-12').detail).toBeNull()
  })

  it('is red only when cost passed the budget', () => {
    const hero = homeHero(ticket({ overCents: 2_000, leftCents: -5_000 }), '2027-01')
    expect(hero).toEqual({ label: 'Enero · te pasaste por', amountCents: 2_000, over: true, detail: null })
  })

  it('says what is missing when fixed expenses to pay do not fit', () => {
    const hero = homeHero(ticket({ leftCents: -3_000 }), '2026-12')
    expect(hero.label).toBe('Diciembre · con los fijos por pagar te faltan')
    expect(hero.amountCents).toBe(3_000)
    expect(hero.over).toBe(false)
  })
})

describe('paymentDate', () => {
  it('is the day after the current period closes', () => {
    expect(paymentDate('2026-12-14', 4)).toBe('2027-01-05')
    expect(paymentDate('2026-12-03', 4)).toBe('2026-12-05')
  })
})

describe('accountSummary', () => {
  it('shows a debit balance as available', () => {
    const s = accountSummary({ type: 'debit', statement_day: null }, 123_456, '2026-12-14')
    expect(s.subtitle).toBe('Disponible')
    expect(clean(s.value)).toBe('$1,234.56')
    expect(s.valueSub).toBeUndefined()
  })

  it('shows what a card owes and when it is paid', () => {
    const s = accountSummary({ type: 'credit', statement_day: 4 }, 50_000, '2026-12-14')
    expect(s.subtitle).toBe('Pagas el 5 ene')
    expect(clean(s.value)).toBe('$500.00')
    expect(s.valueSub).toBe('por pagar')
  })

  it('shows a credit in favor', () => {
    const s = accountSummary({ type: 'credit', statement_day: 4 }, -1_000, '2026-12-14')
    expect(clean(s.value)).toBe('$10.00')
    expect(s.valueSub).toBe('a favor')
  })

  it('waits for the balance', () => {
    expect(accountSummary({ type: 'credit', statement_day: null }, undefined, '2026-12-14')).toEqual({
      subtitle: 'Crédito',
      value: '…',
    })
  })
})

describe('cardText', () => {
  // Fake accounts only.
  const credit = { type: 'credit' as const, name: 'Tarjeta Prueba', last_four: ['1111', '2222'] }
  const cash = { type: 'cash' as const, name: 'Cartera', last_four: [] }

  it('says what a card owes, with its first ending', () => {
    const text = cardText(credit, 123_456)
    expect(text.kind).toBe('Crédito')
    expect(text.label).toBe('Por pagar')
    expect(clean(text.amount)).toBe('$1,234.56')
    expect(text.lastFour).toBe('1111')
    expect(clean(text.ariaLabel)).toBe('Tarjeta Prueba, crédito terminación 1111. Por pagar $1,234.56')
  })

  it('says "A favor" when the card owes you', () => {
    const text = cardText(credit, -5_000)
    expect(text.label).toBe('A favor')
    expect(clean(text.amount)).toBe('$50.00')
  })

  it('shows what is available on other accounts', () => {
    const text = cardText(cash, 80_000)
    expect(text.kind).toBe('Efectivo')
    expect(text.label).toBe('Disponible')
    expect(text.lastFour).toBeNull()
  })

  it('waits for the balance', () => {
    expect(cardText(cash, undefined).amount).toBe('…')
  })
})

describe('recentLabel', () => {
  // Fake accounts only.
  const credit = { id: 'a', type: 'credit' as const, name: 'Tarjeta Prueba' }
  const debit = { id: 'b', type: 'debit' as const, name: 'Débito Demo' }
  const otherCredit = { id: 'c', type: 'credit' as const, name: 'Tarjeta Dos' }

  it('names the type when it is the only one', () => {
    expect(recentLabel(credit, [credit, debit])).toBe('Crédito')
  })

  it('names the account when another has the same type', () => {
    expect(recentLabel(credit, [credit, debit, otherCredit])).toBe('Tarjeta Prueba')
  })
})
