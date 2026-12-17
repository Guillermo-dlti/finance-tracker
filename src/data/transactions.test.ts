import { describe, expect, it, vi } from 'vitest'
import { recentTransactionsQuery, transactionKeys } from './transactions'

// Records the query built for Supabase; resolves with no rows.
const calls: [string, unknown[]][] = []
vi.mock('../lib/supabase', () => {
  const builder: Record<string, unknown> = {}
  for (const method of ['from', 'select', 'eq', 'order', 'limit', 'or']) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, args])
      return builder
    }
  }
  builder.then = (resolve: (value: unknown) => void) => resolve({ data: [], error: null })
  return { supabase: builder }
})

const run = async (accountId: string | null) => {
  calls.length = 0
  const options = recentTransactionsQuery(3, accountId)
  // @ts-expect-error -- the query context isn't used by this queryFn
  await options.queryFn?.({})
  return calls
}

describe('recentTransactionsQuery', () => {
  it('lists the newest confirmed transactions of every account', async () => {
    const built = await run(null)
    expect(built).toContainEqual(['eq', ['status', 'confirmed']])
    expect(built).toContainEqual(['limit', [3]])
    expect(built.some(([method]) => method === 'or')).toBe(false)
  })

  it('keeps those of one account, on either side of a transfer', async () => {
    const built = await run('acc-test')
    expect(built).toContainEqual(['or', ['account_id.eq.acc-test,to_account_id.eq.acc-test']])
  })

  it('caches each account apart, under the transactions key', () => {
    expect(recentTransactionsQuery(3, 'acc-test').queryKey).toEqual([
      'transactions',
      'recent',
      3,
      'acc-test',
    ])
    expect(recentTransactionsQuery(3).queryKey).toEqual(transactionKeys.recent(3))
    expect(recentTransactionsQuery(3).queryKey[0]).toBe(transactionKeys.all[0])
  })
})
