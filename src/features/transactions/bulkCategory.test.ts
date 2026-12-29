import { describe, expect, it } from 'vitest'
import type { Transaction } from '../../lib/types'
import { bulkCategoryInput, commonCategoryKind } from './bulkCategory'

// Fake test data only.
const tx = (extra: Partial<Transaction> = {}): Transaction => ({
  user_id: 'u1',
  created_at: '',
  updated_at: '',
  id: 'tx-1',
  type: 'expense',
  amount_cents: 25000,
  occurred_on: '2027-01-10',
  account_id: 'acc-1',
  to_account_id: null,
  category_id: 'food',
  description: 'Tienda de ejemplo',
  merchant: null,
  note: 'nota',
  status: 'confirmed',
  source: 'manual',
  email_message_id: null,
  sources: [],
  possible_duplicate_of: null,
  budget_month: null,
  refund_splits: [],
  concept: null,
  ...extra,
})

const regular = { id: 'other', is_refund: false }
const refund = { id: 'refund-2', is_refund: true }

describe('bulkCategoryInput', () => {
  it('changes only the category of an expense', () => {
    expect(bulkCategoryInput(tx(), regular, { is_refund: false })).toEqual({
      type: 'expense',
      amount_cents: 25000,
      occurred_on: '2027-01-10',
      account_id: 'acc-1',
      to_account_id: null,
      category_id: 'other',
      description: 'Tienda de ejemplo',
      note: 'nota',
      budget_month: null,
      refund_splits: [],
    })
  })

  it('keeps the budget month and splits between refunds', () => {
    const splits = [{ category_id: 'food', amount_cents: 1000 }]
    const t = tx({ type: 'income', budget_month: '2026-12-01', refund_splits: splits })
    const input = bulkCategoryInput(t, refund, { is_refund: true })
    expect(input.budget_month).toBe('2026-12-01')
    expect(input.refund_splits).toEqual(splits)
  })

  it('drops what was sent elsewhere when a refund stops being one', () => {
    const t = tx({ type: 'income', income_parts: [{ category_id: 'other', amount_cents: 1000 }] })
    expect(bulkCategoryInput(t, regular, { is_refund: true }).income_parts).toEqual([])
    expect(bulkCategoryInput(t, refund, { is_refund: true })).not.toHaveProperty('income_parts')
  })

  it('resets the budget month and drops splits when a refund becomes a regular income', () => {
    const t = tx({
      type: 'income',
      budget_month: '2026-12-01',
      refund_splits: [{ category_id: 'food', amount_cents: 1000 }],
    })
    const input = bulkCategoryInput(t, regular, { is_refund: true })
    expect(input.budget_month).toBeNull()
    expect(input.refund_splits).toEqual([])
  })

  it('resets the budget month when a regular income becomes a refund', () => {
    const t = tx({ type: 'income', budget_month: '2027-02-01' })
    expect(bulkCategoryInput(t, refund, { is_refund: false }).budget_month).toBeNull()
    expect(bulkCategoryInput(t, regular, { is_refund: false }).budget_month).toBe('2027-02-01')
  })
})

describe('commonCategoryKind', () => {
  it('is the shared kind, or null when mixed or with a transfer', () => {
    expect(commonCategoryKind([tx(), tx()])).toBe('expense')
    expect(commonCategoryKind([tx({ type: 'income' })])).toBe('income')
    expect(commonCategoryKind([tx(), tx({ type: 'income' })])).toBeNull()
    expect(commonCategoryKind([tx({ type: 'transfer' })])).toBeNull()
    expect(commonCategoryKind([])).toBeNull()
  })
})
