import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, Category, ReviewTransaction } from '../lib/types'
import { ReviewScreen } from './ReviewScreen'

// Fake test data only.
const categories = [
  { id: 'cat-food', name: 'Comida', kind: 'expense', is_refund: false, archived: false },
] as Category[]
const accounts = [{ id: 'acc-1', name: 'Débito', type: 'debit', archived: false }] as Account[]

const item = (id: string, extra: Partial<ReviewTransaction> = {}) =>
  ({
    id,
    type: 'expense',
    amount_cents: 10000,
    occurred_on: '2026-12-10',
    account_id: 'acc-1',
    to_account_id: null,
    category_id: 'cat-food',
    description: `TIENDA ${id}`,
    merchant: null,
    note: null,
    status: 'pending_review',
    possible_duplicate_of: null,
    budget_month: null,
    refund_splits: [],
    ...extra,
  }) as ReviewTransaction

let items: ReviewTransaction[] = []
const confirmReview = vi.fn()

vi.mock('../data/review', () => ({
  usePendingReview: () => ({ isPending: false, error: null, data: { items, duplicates: new Map() } }),
  useImportErrorCount: () => ({ data: 0 }),
  useConfirmReview: () => ({ mutateAsync: confirmReview, isPending: false, error: null }),
  useDiscardReview: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false, error: null }),
}))

vi.mock('../data/transactions', () => ({
  useRecentCategoryIds: () => ({ data: [] }),
  useAccountTransactionsSince: () => ({ data: undefined }),
}))

vi.mock('../data/lookups', () => ({
  useLookups: () => ({
    categories: { data: categories },
    accountsById: new Map(accounts.map((a) => [a.id, a])),
    categoriesById: new Map(categories.map((c) => [c.id, c])),
  }),
}))

function setup() {
  render(
    <MemoryRouter>
      <ReviewScreen />
    </MemoryRouter>,
  )
  return userEvent.setup()
}

describe('ReviewScreen Confirmar todos', () => {
  beforeEach(() => confirmReview.mockReset().mockResolvedValue(undefined))

  it('confirms only the complete ones', async () => {
    items = [
      item('a'),
      item('b', { category_id: null }),
      item('c', { possible_duplicate_of: 'manual-1' }),
      item('d', { amount_cents: 25000 }),
    ]
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Confirmar todos (2)' }))
    expect(confirmReview.mock.calls.map(([input]) => input)).toEqual([
      { id: 'a', amount_cents: 10000, category_id: 'cat-food', budget_month: null, refund_splits: [] },
      { id: 'd', amount_cents: 25000, category_id: 'cat-food', budget_month: null, refund_splits: [] },
    ])
  })

  it('uses what each card shows, edited or not', async () => {
    items = [item('a'), item('b', { category_id: null, amount_cents: null })]
    const user = setup()
    expect(screen.getByRole('button', { name: 'Confirmar todos (1)' })).toBeInTheDocument()

    const [amountA, amountB] = screen.getAllByRole('textbox', { name: 'Monto' })
    await user.clear(amountA)
    await user.type(amountA, '120.50')
    await user.type(amountB, '80')
    await user.click(screen.getByRole('button', { name: 'Categoría: sin elegir' }))
    await user.click(screen.getByRole('option', { name: 'Comida' }))

    await user.click(screen.getByRole('button', { name: 'Confirmar todos (2)' }))
    expect(confirmReview.mock.calls.map(([input]) => input)).toEqual([
      { id: 'a', amount_cents: 12050, category_id: 'cat-food', budget_month: null, refund_splits: [] },
      { id: 'b', amount_cents: 8000, category_id: 'cat-food', budget_month: null, refund_splits: [] },
    ])
  })

  it('stops counting a card whose amount is cleared', async () => {
    items = [item('a'), item('b')]
    const user = setup()
    await user.clear(screen.getAllByRole('textbox', { name: 'Monto' })[1])
    expect(screen.getByRole('button', { name: 'Confirmar todos (1)' })).toBeInTheDocument()
  })

  it('says how many failed', async () => {
    items = [item('a'), item('b')]
    confirmReview.mockRejectedValueOnce(new Error('offline'))
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Confirmar todos (2)' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo confirmar 1 movimiento')
  })

  it('hides the button when none is complete', () => {
    items = [item('a', { category_id: null })]
    setup()
    expect(screen.queryByRole('button', { name: /Confirmar todos/ })).toBeNull()
  })
})
