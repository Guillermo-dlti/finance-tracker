import { describe, expect, it } from 'vitest'
import type { Category, ReviewTransaction } from '../../lib/types'
import { confirmableReviews } from './confirmAll'

// Fake test data only.
const base = { user_id: 'u1', created_at: '', updated_at: '' }

const category = (id: string, kind: Category['kind'], is_refund = false): Category => ({
  ...base,
  id,
  name: id,
  kind,
  icon: '🛒',
  color: '#000000',
  sort_order: 0,
  archived: false,
  is_refund,
  is_fixed: false,
})

const categoriesById = new Map(
  [category('food', 'expense'), category('salary', 'income'), category('refund', 'income', true)].map(
    (c) => [c.id, c],
  ),
)

const item = (id: string, extra: Partial<ReviewTransaction> = {}): ReviewTransaction => ({
  ...base,
  id,
  type: 'expense',
  amount_cents: 10000,
  occurred_on: '2027-01-10',
  account_id: 'acc-1',
  to_account_id: null,
  category_id: 'food',
  description: 'TIENDA EJEMPLO',
  merchant: null,
  note: null,
  status: 'pending_review',
  source: 'gmail',
  email_message_id: null,
  possible_duplicate_of: null,
  budget_month: null,
  refund_splits: [],
  concept: null,
  ...extra,
})

describe('confirmableReviews', () => {
  it('keeps the ones with an amount and a category, with their stored values', () => {
    expect(confirmableReviews([item('a')], categoriesById)).toEqual([
      { id: 'a', amount_cents: 10000, category_id: 'food', budget_month: null, refund_splits: [] },
    ])
  })

  it('skips missing amounts, missing categories and possible duplicates', () => {
    const items = [
      item('no-amount', { amount_cents: null }),
      item('zero', { amount_cents: 0 }),
      item('no-category', { category_id: null }),
      item('unknown-category', { category_id: 'gone' }),
      item('duplicate', { possible_duplicate_of: 'manual-1' }),
    ]
    expect(confirmableReviews(items, categoriesById)).toEqual([])
  })

  it('confirms transfers without a category', () => {
    const transfer = item('t', { type: 'transfer', category_id: null, to_account_id: 'acc-2' })
    expect(confirmableReviews([transfer], categoriesById)).toEqual([
      { id: 't', amount_cents: 10000, category_id: null, budget_month: null, refund_splits: [] },
    ])
  })

  it('keeps a chosen budget month and drops the automatic one', () => {
    const late = item('i', { type: 'income', category_id: 'salary', occurred_on: '2027-01-29' })
    const chosen = item('j', { ...late, id: 'j', budget_month: '2027-01-01' })
    const auto = item('k', { ...late, id: 'k', budget_month: '2027-02-01' })
    expect(confirmableReviews([late, chosen, auto], categoriesById).map((r) => r.budget_month)).toEqual([
      null,
      '2027-01-01',
      null,
    ])
  })

  it('keeps valid refund splits and skips refunds split beyond their amount', () => {
    const ok = item('r1', {
      type: 'income',
      category_id: 'refund',
      refund_splits: [{ category_id: 'food', amount_cents: 4000 }],
    })
    const over = item('r2', {
      type: 'income',
      category_id: 'refund',
      refund_splits: [{ category_id: 'food', amount_cents: 40000 }],
    })
    const result = confirmableReviews([ok, over], categoriesById)
    expect(result.map((r) => r.id)).toEqual(['r1'])
    expect(result[0].refund_splits).toEqual([{ category_id: 'food', amount_cents: 4000 }])
  })
})
