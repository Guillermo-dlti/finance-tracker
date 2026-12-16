import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, Category, DebtBalance, Person, PersonSender, ReviewTransaction } from '../lib/types'
import { ReviewScreen } from './ReviewScreen'

// Fake test data only.
const categories = [
  { id: 'cat-food', name: 'Comida', kind: 'expense', is_refund: false, archived: false, role: null },
  { id: 'cat-refund', name: 'Reembolso', kind: 'income', is_refund: true, archived: false, role: null },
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

const people = [{ id: 'ana', name: 'Persona Uno', archived: false }] as Person[]
let openDebts: DebtBalance[] = []
let senders: PersonSender[] = []
const saveWithDebts = vi.fn()

vi.mock('../data/people', () => ({
  usePeople: () => ({ data: people }),
  useOpenDebts: () => ({ data: openDebts }),
  usePersonSenders: () => ({ data: senders }),
  useSaveTransactionWithDebts: () => ({ mutate: saveWithDebts, isPending: false, error: null }),
}))

/** Persona Uno owes 300.00 of a 900.00 dinner (fake). */
const share = {
  id: 'debt-1',
  user_id: 'u',
  person_id: 'ana',
  direction: 'owed_to_me',
  i_owe_kind: null,
  amount_cents: 30000,
  description: null,
  occurred_on: '2026-12-01',
  transaction_id: 'tx-dinner',
  category_id: null,
  created_at: '2026-12-01T00:00:00Z',
  paid_cents: 0,
  pending_cents: 30000,
  transaction_description: 'Cena de prueba',
  transaction_merchant: null,
  transaction_category_id: 'cat-food',
  transaction_amount_cents: 90000,
} as DebtBalance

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

beforeEach(() => {
  openDebts = []
  senders = []
  saveWithDebts.mockReset()
  confirmReview.mockReset().mockResolvedValue(undefined)
})

describe('ReviewScreen Confirmar todos', () => {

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

describe('ReviewScreen payment suggestion', () => {
  const spei = (id: string, extra: Partial<ReviewTransaction> = {}) =>
    item(id, {
      type: 'income',
      amount_cents: 20000,
      category_id: null,
      description: 'SPEI RECIBIDO',
      merchant: 'REMITENTE DE PRUEBA',
      ...extra,
    })

  it('asks by remembered sender and links the payment with one tap', async () => {
    openDebts = [share]
    senders = [{ user_id: 'u', sender_key: 'remitente de prueba', person_id: 'ana', created_at: '' }]
    items = [spei('a')]
    const user = setup()
    expect(screen.getByText('¿Es el pago de Persona Uno?')).toBeInTheDocument()
    expect(screen.getByText('$200.00 de $300.00 pendientes')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sí, ligar' }))
    expect(saveWithDebts).toHaveBeenCalledWith({
      id: 'a',
      fromStatus: 'pending_review',
      fields: {
        status: 'confirmed',
        amount_cents: 20000,
        category_id: 'cat-refund',
        budget_month: null,
        refund_splits: [{ category_id: 'cat-food', amount_cents: 20000 }],
      },
      payments: [{ debt_id: 'debt-1', amount_cents: 20000 }],
    })
  })

  it('asks by the exact pending amount of a debt', () => {
    openDebts = [share]
    items = [spei('a', { amount_cents: 30000, merchant: 'OTRO REMITENTE' })]
    setup()
    expect(screen.getByText('$300.00 de $300.00 pendientes')).toBeInTheDocument()
  })

  it('does not ask without open debts or a match', () => {
    items = [spei('a')]
    setup()
    expect(screen.queryByText(/Es el pago de/)).toBeNull()
  })

  it('"No" hides the question and lets "Confirmar todos" include the card', async () => {
    openDebts = [share]
    items = [spei('a', { amount_cents: 30000, category_id: 'cat-refund' }), item('b')]
    const user = setup()
    expect(screen.getByRole('button', { name: 'Confirmar todos (1)' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'No' }))
    expect(screen.queryByText(/Es el pago de/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Confirmar todos (2)' })).toBeInTheDocument()
    expect(saveWithDebts).not.toHaveBeenCalled()
  })
})
