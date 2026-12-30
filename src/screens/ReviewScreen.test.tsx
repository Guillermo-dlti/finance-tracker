import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, Category, DebtBalance, Person, PersonSender, ReviewTransaction } from '../lib/types'
import { UndoDeleteContext } from '../features/transactions/undoContext'
import { ReviewScreen } from './ReviewScreen'

// Fake test data only.
const categories = [
  { id: 'cat-food', name: 'Comida', kind: 'expense', is_refund: false, archived: false, role: null },
  { id: 'cat-other', name: 'Otros ingresos', kind: 'income', is_refund: false, archived: false, role: null },
  { id: 'cat-collect', name: 'Cobro de deuda', kind: 'income', is_refund: false, archived: false, role: 'debt_settlement' },
  { id: 'cat-refund', name: 'Reembolso', kind: 'income', is_refund: true, archived: false, role: null },
] as Category[]
const accounts = [
  { id: 'acc-1', name: 'Débito', type: 'debit', archived: false },
  { id: 'acc-2', name: 'Crédito', type: 'credit', archived: false },
] as Account[]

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
    source: 'gmail',
    sources: ['gmail'],
    ...extra,
  }) as ReviewTransaction

let items: ReviewTransaction[] = []
const confirmReview = vi.fn()
const discardReview = vi.fn()
const restoreReviews = vi.fn()
const offerUndo = vi.fn()
const forgetCards = vi.fn()
let cardNames = new Map<string, string>()
let walletCards: { id: string; card_name: string; account_id: string }[] = []

vi.mock('../data/shortcuts', async () => ({
  findWalletCard: (await import('../../supabase/functions/_shared/walletCard')).findWalletCard,
  useWalletCardNames: () => ({ data: cardNames }),
  useWalletCards: () => ({ data: walletCards }),
  useForgetLearnedCards: () => ({ mutateAsync: forgetCards }),
}))

vi.mock('../data/review', () => ({
  usePendingReview: () => ({ isPending: false, error: null, data: { items, duplicates: new Map() } }),
  useImportErrorCount: () => ({ data: 0 }),
  useConfirmReview: () => ({ mutateAsync: confirmReview, isPending: false, error: null }),
  useDiscardReview: () => ({ mutateAsync: discardReview, isPending: false, error: null }),
  useRestoreReviews: () => ({ mutateAsync: restoreReviews }),
}))

const people = [
  { id: 'ana', name: 'Persona Uno', archived: false },
  { id: 'beto', name: 'Persona Dos', archived: false },
] as Person[]
let openDebts: DebtBalance[] = []
let senders: PersonSender[] = []
/** Confirmed movements of the sender that pay no debt. */
let otherMovements: number | undefined = 0
const historyCalls = vi.fn()
const saveWithDebts = vi.fn()

vi.mock('../data/people', () => ({
  usePeople: () => ({ data: people }),
  useOpenDebts: () => ({ data: openDebts }),
  usePersonSenders: () => ({ data: senders }),
  useSenderOtherMovements: (key: string | null, exclude: string) => {
    historyCalls(key, exclude)
    return { data: key ? otherMovements : undefined }
  },
  useSaveTransactionWithDebts: () => ({ mutate: saveWithDebts, reset: vi.fn(), isPending: false, error: null }),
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
    accounts: { data: accounts },
    categories: { data: categories },
    accountsById: new Map(accounts.map((a) => [a.id, a])),
    categoriesById: new Map(categories.map((c) => [c.id, c])),
  }),
}))

function setup() {
  render(
    <UndoDeleteContext.Provider
      value={{ pendingIds: new Set(), deleteWithUndo: vi.fn(), deleteEmailsWithUndo: vi.fn(), offerUndo }}
    >
      <MemoryRouter>
        <ReviewScreen />
      </MemoryRouter>
    </UndoDeleteContext.Provider>,
  )
  return userEvent.setup()
}

beforeEach(() => {
  openDebts = []
  senders = []
  otherMovements = 0
  historyCalls.mockReset()
  saveWithDebts.mockReset()
  confirmReview.mockReset().mockResolvedValue(undefined)
  discardReview.mockReset().mockResolvedValue(undefined)
  restoreReviews.mockReset().mockResolvedValue(undefined)
  offerUndo.mockReset()
  forgetCards.mockReset().mockResolvedValue(undefined)
  cardNames = new Map()
  walletCards = []
})

describe('ReviewScreen Wallet card', () => {
  const wallet = (id: string) =>
    item(id, { account_id: null, source: 'wallet', sources: ['wallet'] })
  const choose = (user: ReturnType<typeof setup>, account: string) =>
    user.selectOptions(screen.getByRole('combobox', { name: 'Cuenta' }), account)
  const confirmed = () => confirmReview.mock.calls[0][0]

  beforeEach(() => {
    items = [wallet('a')]
    cardNames = new Map([['a', 'Tarjeta de Prueba']])
  })

  it('remembers the card for the chosen account', async () => {
    const user = setup()
    expect(screen.queryByText(/Se recordará/)).toBeNull()
    await choose(user, 'acc-1')
    expect(screen.getByText('Se recordará esta tarjeta para Débito.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))
    expect(confirmed()).toMatchObject({
      account_id: 'acc-1',
      remember_card: { card_name: 'Tarjeta de Prueba', account_id: 'acc-1' },
    })
  })

  it('does not when refused', async () => {
    const user = setup()
    await choose(user, 'acc-1')
    await user.click(screen.getByRole('button', { name: 'No recordar' }))
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))
    expect(confirmed()).not.toHaveProperty('remember_card')
  })

  it('is included by "Confirmar todos"', async () => {
    const user = setup()
    await choose(user, 'acc-1')
    await user.click(screen.getByRole('button', { name: 'Confirmar todos (1)' }))
    expect(confirmed()).toHaveProperty('remember_card.account_id', 'acc-1')
  })

  it('keeps the account a card already has unless asked to change it', async () => {
    walletCards = [{ id: 'map-1', card_name: 'TARJETA DE PRUEBA •••• 1111', account_id: 'acc-2' }]
    const user = setup()
    await choose(user, 'acc-1')
    expect(screen.getByText('Esta tarjeta está asignada a Crédito y así se queda.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))
    expect(confirmed()).not.toHaveProperty('remember_card')
  })

  it('changes it when asked', async () => {
    walletCards = [{ id: 'map-1', card_name: 'Tarjeta de Prueba', account_id: 'acc-2' }]
    const user = setup()
    await choose(user, 'acc-1')
    await user.click(screen.getByRole('button', { name: 'Cambiar a Débito' }))
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))
    expect(confirmed()).toHaveProperty('remember_card.replace', { id: 'map-1', account_id: 'acc-2' })
  })

  it('says nothing when the card already has that account', async () => {
    walletCards = [{ id: 'map-1', card_name: 'Tarjeta de Prueba', account_id: 'acc-1' }]
    const user = setup()
    await choose(user, 'acc-1')
    expect(screen.queryByText(/tarjeta/i)).toBeNull()
  })

  it('forgets what it learned when the confirmation is undone', async () => {
    const learned = { id: 'map-1', previousAccountId: null }
    confirmReview.mockResolvedValue({ learned })
    const user = setup()
    await choose(user, 'acc-1')
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))
    await act(() => offerUndo.mock.calls[0][1]())
    expect(forgetCards).toHaveBeenCalledWith([learned])
  })

  it('says when the card could not be saved', async () => {
    confirmReview.mockResolvedValue({ cardNotSaved: true })
    const user = setup()
    await choose(user, 'acc-1')
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))
    expect(offerUndo.mock.calls[0][0]).toBe('Movimiento confirmado, sin recordar la tarjeta')
  })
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

describe('ReviewScreen reviewed cards', () => {
  it.each([
    ['Confirmar', 'Movimiento confirmado', confirmReview],
    ['Descartar', 'Movimiento descartado', discardReview],
  ])('%s folds the card away and can be undone', async (button, notice, save) => {
    items = [item('a'), item('b')]
    const user = setup()
    expect(screen.getAllByText('2 pendientes').length).toBeGreaterThan(0)
    const card = screen.getByText('TIENDA a').closest('li')
    await user.click(screen.getAllByRole('button', { name: button })[0])
    expect(save).toHaveBeenCalledTimes(1)
    expect(card).toHaveAttribute('data-leaving')
    expect(screen.getAllByText('1 pendiente').length).toBeGreaterThan(0)
    await waitFor(() => expect(screen.queryByText('TIENDA a')).toBeNull())

    expect(offerUndo).toHaveBeenCalledWith(notice, expect.any(Function))
    await act(() => offerUndo.mock.calls[0][1]())
    expect(restoreReviews).toHaveBeenCalledWith([items[0]])
    expect(screen.getByText('TIENDA a').closest('li')).not.toHaveAttribute('data-leaving')
  })

  it('stays with its error when the save fails', async () => {
    items = [item('a')]
    confirmReview.mockRejectedValueOnce(new Error('offline'))
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))
    expect(screen.getByText('TIENDA a').closest('li')).not.toHaveAttribute('data-leaving')
    expect(offerUndo).not.toHaveBeenCalled()
  })

  it('shows "Todo al día" once the last card is gone', async () => {
    items = [item('a')]
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))
    expect(await screen.findByText('Todo al día')).toBeInTheDocument()
  })

  it('"Confirmar todos" undoes only the ones that were saved', async () => {
    items = [item('a'), item('b'), item('c')]
    confirmReview.mockRejectedValueOnce(new Error('offline'))
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Confirmar todos (3)' }))
    expect(offerUndo).toHaveBeenCalledWith('2 movimientos confirmados', expect.any(Function))
    await act(() => offerUndo.mock.calls[0][1]())
    expect(restoreReviews).toHaveBeenCalledWith([items[1], items[2]])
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
    expect(saveWithDebts.mock.calls[0][0]).toEqual({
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
      rememberSender: false,
    })
    // Already remembered for her: nothing to ask.
    expect(screen.queryByRole('switch')).toBeNull()
  })

  it('asks by the exact pending amount of a debt', () => {
    openDebts = [share]
    items = [spei('a', { amount_cents: 30000, merchant: 'OTRO REMITENTE' })]
    setup()
    expect(screen.getByText('$300.00 de $300.00 pendientes')).toBeInTheDocument()
  })

  const linkedWith = () => saveWithDebts.mock.calls[0][0] as { rememberSender: boolean }

  it('offers to remember a new sender, on by default', async () => {
    openDebts = [share]
    items = [spei('a', { amount_cents: 30000 })]
    const user = setup()
    expect(historyCalls).toHaveBeenCalledWith('remitente de prueba', 'a')
    const toggle = screen.getByRole('switch', { name: 'Recordar esta cuenta para Persona Uno' })
    expect(toggle).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Sí, ligar' }))
    expect(linkedWith().rememberSender).toBe(true)
  })

  it('can be turned off before linking', async () => {
    openDebts = [share]
    items = [spei('a', { amount_cents: 30000 })]
    const user = setup()
    await user.click(screen.getByRole('switch', { name: 'Recordar esta cuenta para Persona Uno' }))
    await user.click(screen.getByRole('button', { name: 'Sí, ligar' }))
    expect(linkedWith().rememberSender).toBe(false)
  })

  it('starts off for a sender with movements that are not debt payments', async () => {
    openDebts = [share]
    otherMovements = 3
    items = [spei('a', { amount_cents: 30000 })]
    const user = setup()
    const toggle = screen.getByRole('switch', { name: 'Recordar esta cuenta para Persona Uno' })
    expect(toggle).not.toBeChecked()
    expect(toggle).toHaveAccessibleDescription(
      'Esta cuenta ya tiene 3 movimientos que no son pagos de deudas.',
    )
    await user.click(screen.getByRole('button', { name: 'Sí, ligar' }))
    expect(linkedWith().rememberSender).toBe(false)
  })

  it('starts off for a sender remembered for someone else, and can take it over', async () => {
    openDebts = [share]
    senders = [{ user_id: 'u', sender_key: 'remitente de prueba', person_id: 'beto', created_at: '' }]
    items = [spei('a', { amount_cents: 30000 })]
    const user = setup()
    const toggle = screen.getByRole('switch', { name: 'Recordar esta cuenta para Persona Uno' })
    expect(toggle).not.toBeChecked()
    expect(toggle).toHaveAccessibleDescription(/Ya está recordada para Persona Dos/)
    await user.click(toggle)
    await user.click(screen.getByRole('button', { name: 'Sí, ligar' }))
    expect(linkedWith().rememberSender).toBe(true)
  })

  it('does not offer it without a sender or before its history loads', () => {
    openDebts = [share]
    items = [spei('a', { amount_cents: 30000, merchant: null }), spei('b', { amount_cents: 30000 })]
    otherMovements = undefined
    setup()
    expect(screen.getAllByText('¿Es el pago de Persona Uno?')).toHaveLength(2)
    expect(screen.queryByRole('switch')).toBeNull()
  })

  describe('Es un pago de una persona', () => {
    const noted = { ...share, id: 'debt-2', transaction_id: null, transaction_description: null, transaction_category_id: null, description: 'Anotada', occurred_on: '2026-12-02', amount_cents: 10000, pending_cents: 10000 } as DebtBalance
    const other = { ...share, id: 'debt-3', person_id: 'beto', transaction_id: 'tx-b' } as DebtBalance
    const option = { name: /Es un pago de una persona/ }

    it('spreads a deposit over mixed debts and keeps what is left over', async () => {
      openDebts = [share, noted, other]
      items = [spei('a', { amount_cents: 45000, category_id: 'cat-refund' })]
      const user = setup()
      expect(screen.queryByText(/¿Es el pago de/)).toBeNull()
      await user.click(screen.getByRole('button', option))
      const sheet = within(screen.getByRole('dialog', { name: 'Pago de una persona' }))
      await user.click(sheet.getByRole('button', { name: 'Ligar y confirmar' }))
      expect(sheet.getByRole('alert')).toHaveTextContent('Elige quién te pagó.')
      await user.selectOptions(sheet.getByRole('combobox', { name: 'Te pagó' }), 'ana')
      await user.click(sheet.getByRole('button', { name: 'Ligar y confirmar' }))
      expect(saveWithDebts.mock.calls[0][0]).toEqual({
        id: 'a',
        fromStatus: 'pending_review',
        fields: {
          status: 'confirmed',
          amount_cents: 45000,
          category_id: 'cat-refund',
          budget_month: null,
          refund_splits: [{ category_id: 'cat-food', amount_cents: 30000 }],
        },
        payments: [
          { debt_id: 'debt-1', amount_cents: 30000 },
          { debt_id: 'debt-2', amount_cents: 10000 },
        ],
        incomeParts: [
          { category_id: 'cat-collect', amount_cents: 10000 },
          { category_id: 'cat-other', amount_cents: 5000 },
        ],
        rememberSender: true,
      })
      expect(confirmReview).not.toHaveBeenCalled()
    })

    it('a remembered sender with money left over opens the spread with them chosen', async () => {
      openDebts = [share, other]
      senders = [{ user_id: 'u', sender_key: 'remitente de prueba', person_id: 'ana', created_at: '' }]
      items = [spei('a', { amount_cents: 35000 })]
      const user = setup()
      expect(screen.getByText('$300.00 de $300.00 pendientes · sobran $50.00')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Sí, ligar' })).toBeNull()
      await user.click(screen.getByRole('button', { name: 'Sí, ver reparto' }))
      expect(screen.getByRole('combobox', { name: 'Te pagó' })).toHaveValue('ana')
      expect(screen.getByRole('heading', { name: 'Sobrante' })).toBeInTheDocument()
    })

    it('is only for incomes, while someone owes you', () => {
      openDebts = [share]
      items = [item('a')]
      setup()
      expect(screen.queryByRole('button', option)).toBeNull()
    })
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
