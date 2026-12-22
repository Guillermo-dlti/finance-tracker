// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { firstSuggestSource } from './suggestSource'

// Fake test data only.
const row = (category_id: string, payments: number) => ({
  category_id,
  amount_cents: 10000,
  refund_splits: [],
  debt_payments: Array.from({ length: payments }, (_, i) => ({ id: `p${i}` })),
})

describe('firstSuggestSource', () => {
  it('takes the newest match', () => {
    expect(firstSuggestSource([row('a', 0), row('b', 0)])?.category_id).toBe('a')
  })

  it('skips matches that paid a debt', () => {
    expect(firstSuggestSource([row('refund', 1), row('refund', 2), row('salary', 0)])?.category_id).toBe(
      'salary',
    )
  })

  it('suggests nothing when every match paid a debt', () => {
    expect(firstSuggestSource([row('refund', 1)])).toBeUndefined()
    expect(firstSuggestSource([])).toBeUndefined()
  })
})
