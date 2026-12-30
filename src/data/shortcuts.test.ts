import { beforeEach, describe, expect, it, vi } from 'vitest'
import { rememberWalletCard } from './shortcuts'

// Invented data only.
const calls: unknown[][] = []
let answer: { data: unknown; error: { code: string } | null }

vi.mock('../lib/supabase', () => {
  const query: Record<string, unknown> = {
    then: (resolve: (value: unknown) => void) => resolve(answer),
  }
  for (const method of ['insert', 'update', 'eq', 'select', 'single']) {
    query[method] = (...args: unknown[]) => {
      calls.push([method, ...args])
      return query
    }
  }
  return { supabase: { from: () => query } }
})

beforeEach(() => {
  calls.length = 0
})

describe('rememberWalletCard', () => {
  const card = { card_name: ' Tarjeta de Prueba ', account_id: 'acc-1' }

  it('adds a new mapping', async () => {
    answer = { data: { id: 'map-1' }, error: null }
    expect(await rememberWalletCard(card)).toEqual({ id: 'map-1', previousAccountId: null })
    expect(calls[0]).toEqual(['insert', { card_name: 'Tarjeta de Prueba', account_id: 'acc-1' }])
  })

  it('leaves alone a mapping that already exists', async () => {
    answer = { data: null, error: { code: '23505' } }
    expect(await rememberWalletCard(card)).toBeNull()
    expect(calls.map(([method]) => method)).not.toContain('update')
  })

  it('replaces only the account the user was told about', async () => {
    answer = { data: [{ id: 'map-1' }], error: null }
    const replace = { id: 'map-1', account_id: 'acc-2' }
    expect(await rememberWalletCard({ ...card, replace })).toEqual({
      id: 'map-1',
      previousAccountId: 'acc-2',
    })
    expect(calls).toContainEqual(['eq', 'account_id', 'acc-2'])

    answer = { data: [], error: null }
    expect(await rememberWalletCard({ ...card, replace })).toBeNull()
  })

  it('fails on other errors', async () => {
    answer = { data: null, error: { code: '42501' } }
    await expect(rememberWalletCard(card)).rejects.toEqual({ code: '42501' })
  })
})
