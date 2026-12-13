import { describe, expect, it } from 'vitest'
import type { Account, Transaction } from '../../lib/types'
import { paidPeriod, suggestedPaymentCents } from './cardPayment'

// Fake test data only.
const card = { id: 'card', type: 'credit', statement_day: 4 } as Account

const tx = (occurred_on: string, amount_cents: number, extra: Partial<Transaction> = {}) =>
  ({
    type: 'expense',
    status: 'confirmed',
    account_id: 'card',
    occurred_on,
    amount_cents,
    ...extra,
  }) as Transaction

describe('paidPeriod', () => {
  it('is the period closed right before the payment date', () => {
    expect(paidPeriod('2027-01-05', card)).toEqual({ start: '2026-12-05', end: '2027-01-04' })
    expect(paidPeriod('2027-01-03', card)).toEqual({ start: '2026-11-05', end: '2026-12-04' })
  })

  it('needs a statement day', () => {
    expect(paidPeriod('2027-01-05', { ...card, statement_day: null })).toBeNull()
  })
})

describe('suggestedPaymentCents', () => {
  const period = { start: '2026-12-05', end: '2027-01-04' }

  it('adds the confirmed charges of the period minus refunds', () => {
    const transactions = [
      tx('2026-12-04', 1000), // before the period
      tx('2026-12-05', 20000),
      tx('2027-01-04', 5000),
      tx('2027-01-05', 7000), // after the period
      tx('2026-12-20', 3000, { type: 'income' }), // refund
      tx('2026-12-21', 9000, { status: 'pending_review' }),
      tx('2026-12-22', 9000, { account_id: 'other' }),
    ]
    expect(suggestedPaymentCents(transactions, card, period)).toBe(22000)
  })

  it('suggests nothing when there is nothing to pay', () => {
    expect(suggestedPaymentCents([], card, period)).toBeNull()
  })
})
