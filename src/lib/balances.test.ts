import { describe, expect, it } from 'vitest'
import { creditPeriodCharges, summarize } from './balances'
import type { Transaction } from './types'

type Tx = Pick<Transaction, 'type' | 'amount_cents' | 'status' | 'account_id' | 'occurred_on'>

const CARD = 'card'
const DEBIT = 'debit'

const tx = (overrides: Partial<Tx>): Tx => ({
  type: 'expense',
  amount_cents: 1000,
  status: 'confirmed',
  account_id: CARD,
  occurred_on: '2026-12-10',
  ...overrides,
})

describe('summarize', () => {
  it('sums incomes and expenses and ignores transfers and unconfirmed', () => {
    const result = summarize([
      tx({ type: 'income', amount_cents: 50000 }),
      tx({ type: 'expense', amount_cents: 12000 }),
      tx({ type: 'expense', amount_cents: 3000 }),
      tx({ type: 'transfer', amount_cents: 20000 }),
      tx({ type: 'expense', amount_cents: 99999, status: 'pending_review' }),
      tx({ type: 'expense', amount_cents: 99999, status: 'discarded' }),
    ])
    expect(result).toEqual({ incomeCents: 50000, expenseCents: 15000, balanceCents: 35000 })
  })
})

describe('creditPeriodCharges', () => {
  const period = { start: '2026-11-05', end: '2026-12-04' }

  it('counts expenses minus refunds inside the period, inclusive', () => {
    const total = creditPeriodCharges(
      [
        tx({ occurred_on: '2026-11-05', amount_cents: 1000 }),
        tx({ occurred_on: '2026-12-04', amount_cents: 2000 }),
        tx({ occurred_on: '2026-11-20', type: 'income', amount_cents: 500 }),
        tx({ occurred_on: '2026-11-04', amount_cents: 7777 }), // before
        tx({ occurred_on: '2026-12-05', amount_cents: 8888 }), // after
        tx({ account_id: DEBIT, amount_cents: 6666, occurred_on: '2026-11-20' }), // other account
        tx({ type: 'transfer', amount_cents: 5555, occurred_on: '2026-11-20' }), // payment
        tx({ status: 'pending_review', amount_cents: 4444, occurred_on: '2026-11-20' }),
      ],
      CARD,
      period,
    )
    expect(total).toBe(2500)
  })
})
