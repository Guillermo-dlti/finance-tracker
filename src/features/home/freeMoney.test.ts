import { describe, expect, it } from 'vitest'
import { freeMoney, signedCents } from './freeMoney'

// Invented accounts and amounts only.
const debit = { id: 'd', name: 'Nómina', type: 'debit', archived: false } as const
const cash = { id: 'c', name: 'Cartera', type: 'cash', archived: false } as const
const credit = { id: 'k', name: 'Platino', type: 'credit', archived: false } as const

describe('freeMoney', () => {
  it('is the sum of balances with only debit and cash', () => {
    const r = freeMoney([debit, cash], new Map([['d', 1_000_000], ['c', 50_000]]), 0)
    expect(r.totalCents).toBe(1_050_000)
    expect(r.cards).toEqual([])
    expect(r.assets.map((l) => l.cents)).toEqual([1_000_000, 50_000])
  })

  it('takes off what is owed on a credit card', () => {
    const r = freeMoney([debit, credit], new Map([['d', 1_000_000], ['k', 300_000]]), 0)
    expect(r.cards).toEqual([{ accountId: 'k', name: 'Platino', cents: -300_000 }])
    expect(r.totalCents).toBe(700_000)
  })

  it('adds a card with money in favor', () => {
    const r = freeMoney([debit, credit], new Map([['d', 1_000_000], ['k', -20_000]]), 0)
    expect(r.cards[0].cents).toBe(20_000)
    expect(r.totalCents).toBe(1_020_000)
  })

  it('takes off what is owed to people', () => {
    const r = freeMoney([debit, credit], new Map([['d', 1_000_000], ['k', 300_000]]), 150_000)
    expect(r.owedToPeopleCents).toBe(150_000)
    expect(r.totalCents).toBe(550_000)
  })

  it('leaves out archived accounts', () => {
    const old = { ...debit, id: 'o', archived: true }
    const oldCard = { ...credit, id: 'p', archived: true }
    const r = freeMoney(
      [debit, old, oldCard],
      new Map([['d', 100_000], ['o', 999_000], ['p', 888_000]]),
      0,
    )
    expect(r.assets).toHaveLength(1)
    expect(r.cards).toEqual([])
    expect(r.totalCents).toBe(100_000)
  })

  it('can be negative', () => {
    const r = freeMoney([debit, credit], new Map([['d', 100_000], ['k', 400_000]]), 50_000)
    expect(r.totalCents).toBe(-350_000)
  })

  it('treats an account without a balance as zero', () => {
    expect(freeMoney([debit], new Map(), 0).totalCents).toBe(0)
  })
})

describe('signedCents', () => {
  it('uses a minus sign for negatives and a plus only when asked', () => {
    expect(signedCents(-350_000)).toBe('−$3,500.00')
    expect(signedCents(350_000)).toBe('$3,500.00')
    expect(signedCents(350_000, true)).toBe('+$3,500.00')
    expect(signedCents(0, true)).toBe('$0.00')
  })
})
