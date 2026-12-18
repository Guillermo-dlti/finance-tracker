import { describe, expect, it } from 'vitest'
import { cardText, paymentDate, recentLabel } from './homeText'

const clean = (s: string | null | undefined) => s?.replace(/\s/g, ' ') ?? null

describe('paymentDate', () => {
  it('is the day after the current period closes', () => {
    expect(paymentDate('2026-12-14', 4)).toBe('2027-01-05')
    expect(paymentDate('2026-12-03', 4)).toBe('2026-12-05')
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
