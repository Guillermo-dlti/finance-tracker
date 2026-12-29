import { describe, expect, it } from 'vitest'
import type { Category, ReviewTransaction } from '../../lib/types'
import { confirmableReviews, reviewFields, type ReviewValues } from './confirmAll'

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
  role: null,
})

const food = category('food', 'expense')
const salary = category('salary', 'income')
const refund = category('refund', 'income', true)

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
  sources: [],
  possible_duplicate_of: null,
  budget_month: null,
  refund_splits: [],
  concept: null,
  ...extra,
})

const values = (extra: Partial<ReviewValues> = {}): ReviewValues => ({
  amount: '100.00',
  categoryId: 'food',
  budgetMonth: null,
  splitRows: [],
  leftover: { keep: true, month: null },
  ...extra,
})

describe('reviewFields', () => {
  it('uses the values on screen, not the stored ones', () => {
    const stored = item('a', { amount_cents: 10000, category_id: null })
    expect(reviewFields(stored, values({ amount: '250.50', categoryId: 'food' }), food, [])).toEqual({
      fields: { amount_cents: 25050, category_id: 'food', budget_month: null, refund_splits: [] },
    })
  })

  it('says what is missing', () => {
    expect(reviewFields(item('a'), values({ amount: '' }), food, [])).toEqual({
      error: 'Escribe un monto mayor a cero.',
    })
    expect(reviewFields(item('a'), values({ amount: '0' }), food, [])).toEqual({
      error: 'Escribe un monto mayor a cero.',
    })
    expect(reviewFields(item('a'), values({ categoryId: '' }), undefined, [])).toEqual({
      error: 'Elige una categoría.',
    })
  })

  it('needs an account for a movement that arrived without one, and saves it', () => {
    const wallet = item('w', { account_id: null, source: 'wallet', sources: ['wallet'] })
    expect(reviewFields(wallet, values(), food, [])).toEqual({ error: 'Elige una cuenta.' })
    expect(reviewFields(wallet, values({ accountId: 'acc-2' }), food, [])).toEqual({
      fields: {
        amount_cents: 10000,
        category_id: 'food',
        budget_month: null,
        refund_splits: [],
        account_id: 'acc-2',
      },
    })
  })

  it('confirms transfers without a category', () => {
    const transfer = item('t', { type: 'transfer', category_id: null, to_account_id: 'acc-2' })
    expect(reviewFields(transfer, values({ categoryId: '' }), undefined, [])).toEqual({
      fields: { amount_cents: 10000, category_id: null, budget_month: null, refund_splits: [] },
    })
  })

  it('keeps a chosen budget month and drops the automatic one', () => {
    const late = item('i', { type: 'income', category_id: 'salary', occurred_on: '2027-01-29' })
    const month = (budgetMonth: string | null) =>
      reviewFields(late, values({ categoryId: 'salary', budgetMonth }), salary, [])
    expect(month(null)).toMatchObject({ fields: { budget_month: null } })
    expect(month('2027-01')).toMatchObject({ fields: { budget_month: '2027-01-01' } })
    expect(month('2027-02')).toMatchObject({ fields: { budget_month: null } })
  })

  it('keeps valid refund splits and rejects splits beyond the amount', () => {
    const income = item('r', { type: 'income', category_id: 'refund' })
    const split = (amount: string) =>
      reviewFields(
        income,
        values({ categoryId: 'refund', splitRows: [{ categoryId: 'food', amount }] }),
        refund, [],)
    expect(split('40.00')).toMatchObject({
      fields: { refund_splits: [{ category_id: 'food', amount_cents: 4000 }] },
    })
    expect(split('400.00')).toHaveProperty('error')
  })
})

describe('reviewFields with a refund that brings more than the expense', () => {
  const other = { ...category('other-income', 'income'), name: 'Otros ingresos' }
  const all = [food, other, refund]
  const confirmed = (amount: string, assigned: string, keep = false) =>
    reviewFields(
      item('r', { type: 'income', category_id: 'refund' }),
      values({
        amount,
        categoryId: 'refund',
        splitRows: [{ categoryId: 'food', amount: assigned }],
        leftover: { keep, month: null },
      }),
      refund,
      all,
    )

  it('sends what is left to "Otros ingresos"', () => {
    expect(confirmed('300', '259')).toMatchObject({
      fields: {
        amount_cents: 30000,
        refund_splits: [{ category_id: 'food', amount_cents: 25900 }],
        income_parts: [{ category_id: 'other-income', amount_cents: 4100 }],
      },
    })
  })

  it('has no part when the refund is exactly the expense, or less', () => {
    for (const amount of ['259', '200']) {
      const result = confirmed(amount, amount)
      expect(result).toHaveProperty('fields')
      expect(result).not.toHaveProperty('fields.income_parts')
    }
  })

  it('leaves it unassigned when asked to', () => {
    expect(confirmed('300', '259', true)).not.toHaveProperty('fields.income_parts')
  })
})

describe('confirmableReviews', () => {
  const fields = { amount_cents: 10000, category_id: 'food', budget_month: null, refund_splits: [] }

  it('takes the cards that are ready, in list order', () => {
    const ready = new Map([
      ['b', { ...fields, amount_cents: 500 }],
      ['a', fields],
    ])
    expect(confirmableReviews([item('a'), item('b'), item('c')], ready)).toEqual([
      { id: 'a', ...fields },
      { id: 'b', ...fields, amount_cents: 500 },
    ])
  })

  it('skips possible duplicates and cards no longer listed', () => {
    const ready = new Map([
      ['dup', fields],
      ['gone', fields],
    ])
    expect(confirmableReviews([item('dup', { possible_duplicate_of: 'manual-1' })], ready)).toEqual([])
  })

  it('skips cards still asking "¿Es el pago de…?"', () => {
    const ready = new Map([
      ['a', fields],
      ['b', fields],
    ])
    expect(confirmableReviews([item('a'), item('b')], ready, new Set(['a']))).toEqual([
      { id: 'b', ...fields },
    ])
  })
})
