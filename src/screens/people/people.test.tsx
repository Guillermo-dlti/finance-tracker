import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  Account,
  Category,
  DebtBalance,
  Person,
  PersonBalance,
  PersonSender,
  Transaction,
} from '../../lib/types'
import { PeopleScreen } from './PeopleScreen'
import { PersonFormScreen } from './PersonFormScreen'
import { PersonScreen } from './PersonScreen'

// Fake test data only.
const NOW = '2026-12-01T00:00:00Z'
const person = (id: string, name: string, archived = false): Person => ({
  id,
  user_id: 'u',
  name,
  archived,
  created_at: NOW,
  updated_at: NOW,
})
let people: Person[] = []
let balances: PersonBalance[] = []
let debts: DebtBalance[] = []
let senders: PersonSender[] = []
const payments = new Map<string, unknown[]>()
const transactions = new Map<string, Transaction>()
let monthExpenses: Transaction[] = []
let expenseShares: { transaction_id: string; person_id: string; amount_cents: number }[] = []
const expense = (id: string, description: string, extra: Partial<Transaction> = {}) =>
  ({
    id,
    type: 'expense',
    status: 'confirmed',
    amount_cents: 40000,
    description,
    merchant: null,
    category_id: 'cat-food',
    account_id: 'acc-1',
    occurred_on: '2026-12-12',
    budget_month: null,
    ...extra,
  }) as Transaction

const categories = [
  { id: 'cat-food', name: 'Comida', kind: 'expense', role: null, archived: false },
  { id: 'cat-loans', name: 'Préstamos', kind: 'expense', role: 'loans', archived: false },
] as Category[]
const accounts = [{ id: 'acc-1', name: 'Débito', type: 'debit', archived: false }] as Account[]

const savePerson = vi.fn()
const setArchived = vi.fn()
const forgetSender = vi.fn()
const deleteDebt = vi.fn()
const openTransactionSheet = vi.fn()
const mutation = (fn: ReturnType<typeof vi.fn>) => ({
  mutate: fn,
  mutateAsync: fn,
  isPending: false,
  error: null,
})

vi.mock('../../data/people', () => ({
  usePeople: () => ({ isPending: false, error: null, data: people }),
  usePersonBalances: () => ({ isPending: false, error: null, data: balances }),
  usePersonDebts: () => ({
    isPending: false,
    error: null,
    data: { debts, payments, transactions },
  }),
  usePersonSenders: () => ({ isPending: false, error: null, data: senders }),
  useSavePerson: () => mutation(savePerson),
  useSetPersonArchived: () => mutation(setArchived),
  useForgetSender: () => mutation(forgetSender),
  useDeleteDebt: () => mutation(deleteDebt),
  useSaveDebt: () => mutation(vi.fn()),
  useMonthExpensesWithDebts: () => ({
    isPending: false,
    error: null,
    data: { expenses: monthExpenses, shares: expenseShares, paidTransactionIds: new Set(['tx-pago']) },
  }),
}))

vi.mock('../../data/totals', () => ({
  useMonthRange: () => ({ min: '2026-01', max: '2026-12' }),
  useMonthsWithData: () => ({ data: undefined }),
}))

vi.mock('../../data/lookups', () => ({
  useLookups: () => ({
    categories: { data: categories },
    accountsById: new Map(accounts.map((a) => [a.id, a])),
    categoriesById: new Map(categories.map((c) => [c.id, c])),
  }),
}))

vi.mock('../../data/transactions', () => ({ useRecentCategoryIds: () => ({ data: [] }) }))

vi.mock('../../features/transactions/sheetContext', () => ({
  useTransactionSheet: () => ({ openTransactionSheet }),
}))

function debt(id: string, fields: Partial<DebtBalance> = {}): DebtBalance {
  const amount = fields.amount_cents ?? 30000
  const paid = fields.paid_cents ?? 0
  return {
    id,
    user_id: 'u',
    person_id: 'ana',
    direction: 'owed_to_me',
    i_owe_kind: null,
    amount_cents: amount,
    description: null,
    occurred_on: '2026-12-10',
    transaction_id: 'tx-dinner',
    category_id: null,
    created_at: NOW,
    paid_cents: paid,
    pending_cents: amount - paid,
    transaction_description: 'Cena de prueba',
    transaction_merchant: null,
    transaction_category_id: 'cat-food',
    transaction_amount_cents: 90000,
    ...fields,
  }
}

function Where() {
  const { pathname } = useLocation()
  return <p data-testid="where">{pathname}</p>
}

function setup(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="mas/personas" element={<PeopleScreen />} />
        <Route path="mas/personas/nueva" element={<PersonFormScreen />} />
        <Route path="mas/personas/:personId" element={<PersonScreen />} />
        <Route path="mas/personas/:personId/editar" element={<PersonFormScreen />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
  return userEvent.setup()
}

beforeEach(() => {
  people = [person('ana', 'Persona Uno'), person('beto', 'Persona Dos'), person('caro', 'Persona Tres', true)]
  balances = [
    { person_id: 'ana', user_id: 'u', name: 'Persona Uno', archived: false, owed_to_me_cents: 50000, i_owe_cents: 20000, open_debts: 2 },
    { person_id: 'beto', user_id: 'u', name: 'Persona Dos', archived: false, owed_to_me_cents: 0, i_owe_cents: 0, open_debts: 0 },
    { person_id: 'caro', user_id: 'u', name: 'Persona Tres', archived: true, owed_to_me_cents: 0, i_owe_cents: 15000, open_debts: 1 },
  ]
  debts = []
  senders = []
  monthExpenses = []
  expenseShares = []
  payments.clear()
  transactions.clear()
  for (const fn of [savePerson, setArchived, forgetSender, deleteDebt, openTransactionSheet]) fn.mockReset()
})

describe('PeopleScreen', () => {
  it('lists people with their balance, the totals and the archived ones apart', () => {
    setup('/mas/personas')
    const total = screen.getByRole('heading', { name: 'En total' }).closest('section')!
    expect(within(total).getByText('$500.00')).toBeInTheDocument()
    expect(within(total).getByText('$350.00')).toBeInTheDocument()

    const ana = screen.getByRole('link', { name: /Persona Uno/ })
    expect(ana).toHaveAttribute('href', '/mas/personas/ana')
    expect(ana).toHaveTextContent('Te debe $500.00 · le debes $200.00')
    expect(screen.getByRole('link', { name: /Persona Dos/ })).toHaveTextContent('Están a mano')
    const archived = screen.getByRole('heading', { name: 'Archivadas' }).closest('section')!
    expect(within(archived).getByRole('link', { name: /Persona Tres/ })).toHaveTextContent('Le debes $150.00')
  })
})

describe('PersonScreen', () => {
  beforeEach(() => {
    debts = [
      debt('dinner', { paid_cents: 10000 }),
      debt('old', { transaction_id: null, description: 'Préstamo de antes', amount_cents: 30000, occurred_on: '2026-11-02', transaction_description: null }),
      debt('mine', { direction: 'i_owe', transaction_id: null, i_owe_kind: 'expense', category_id: 'cat-food', amount_cents: 20000, description: 'Boletos', transaction_description: null }),
      debt('paid', { amount_cents: 5000, paid_cents: 5000, description: 'Taxi', transaction_description: null }),
    ]
    transactions.set('tx-dinner', { id: 'tx-dinner', occurred_on: '2026-12-10', account_id: 'acc-1' } as Transaction)
    transactions.set('tx-pay', { id: 'tx-pay', occurred_on: '2026-12-12', account_id: 'acc-1' } as Transaction)
    payments.set('dinner', [
      { id: 'p1', debt_id: 'dinner', transaction_id: 'tx-pay', amount_cents: 10000, transaction: transactions.get('tx-pay') },
    ])
  })

  it('shows the balance and the open debts with what was paid and what is pending', () => {
    setup('/mas/personas/ana')
    expect(screen.getByRole('heading', { level: 1, name: 'Persona Uno' })).toBeInTheDocument()
    expect(screen.getByText('Te debe', { selector: '.hero-label' })).toBeInTheDocument()
    expect(screen.getByText('$300.00', { selector: '.hero-number' })).toBeInTheDocument()

    const owed = screen.getByRole('heading', { name: 'Te debe' }).closest('section')!
    const dinner = within(owed).getByRole('button', { name: /Cena de prueba/ })
    expect(dinner).toHaveTextContent('10 dic · Gasto compartido')
    expect(dinner).toHaveTextContent('$200.00')
    expect(dinner).toHaveTextContent('Pagado $100.00 de $300.00')
    expect(within(dinner).getByRole('progressbar', { name: 'Pagado' })).toHaveAttribute('aria-valuenow', '33')
    expect(within(owed).getByRole('button', { name: /Préstamo de antes/ })).toHaveTextContent('Sin movimiento')

    const iOwe = screen.getByRole('heading', { name: 'Le debes' }).closest('section')!
    expect(within(iOwe).getByRole('button', { name: /Boletos/ })).toHaveTextContent('Gasto tuyo · Comida')

    expect(screen.getByText('Saldadas (1)')).toBeInTheDocument()
  })

  it('opens the quick entry for a loan or a payment with the person chosen', async () => {
    const user = setup('/mas/personas/ana')
    await user.click(screen.getByRole('button', { name: 'Le presté' }))
    expect(openTransactionSheet).toHaveBeenLastCalledWith(undefined, { kind: 'loan', personId: 'ana' })
    await user.click(screen.getByRole('button', { name: 'Te pagó' }))
    expect(openTransactionSheet).toHaveBeenLastCalledWith(undefined, {
      kind: 'payment',
      personId: 'ana',
      type: 'income',
    })
    await user.click(screen.getByRole('button', { name: 'Le pagaste' }))
    expect(openTransactionSheet).toHaveBeenLastCalledWith(undefined, {
      kind: 'payment',
      personId: 'ana',
      type: 'expense',
    })
  })

  it('links an expense already saved: the eligible ones, a search, then the share form', async () => {
    monthExpenses = [
      expense('tx-cena', 'Cena de prueba'),
      expense('tx-cine', 'Cine de prueba'),
      expense('tx-ligado', 'Súper de prueba'),
      expense('tx-pago', 'Pago a Persona Uno'),
      expense('tx-ingreso', 'Ingreso de prueba', { type: 'income' }),
    ]
    expenseShares = [{ transaction_id: 'tx-ligado', person_id: 'ana', amount_cents: 1000 }]
    const user = setup('/mas/personas/ana')
    await user.click(screen.getByRole('button', { name: 'Ligar un cargo' }))
    const sheet = screen.getByRole('dialog', { name: 'Ligar un cargo' })
    expect(within(sheet).getByText('Cena de prueba')).toBeInTheDocument()
    expect(within(sheet).getByText('Cine de prueba')).toBeInTheDocument()
    for (const left of ['Súper de prueba', 'Pago a Persona Uno', 'Ingreso de prueba']) {
      expect(within(sheet).queryByText(left)).toBeNull()
    }

    await user.type(within(sheet).getByRole('searchbox', { name: 'Buscar por descripción' }), 'cine')
    expect(within(sheet).queryByText('Cena de prueba')).toBeNull()
    await user.click(within(sheet).getByText('Cine de prueba'))
    expect(openTransactionSheet).toHaveBeenLastCalledWith(monthExpenses[1], {
      kind: 'share',
      personId: 'ana',
    })
  })

  it('does not link charges to an archived person', () => {
    setup('/mas/personas/caro')
    expect(screen.queryByRole('button', { name: 'Ligar un cargo' })).toBeNull()
  })

  it('offers payments only in the direction that has something pending', () => {
    setup('/mas/personas/beto')
    expect(screen.getByRole('button', { name: 'Le presté' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Te pagó' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Le pagaste' })).toBeNull()
  })

  it('opens a share with its payments and its original expense', async () => {
    const user = setup('/mas/personas/ana')
    await user.click(screen.getByRole('button', { name: /Cena de prueba/ }))
    const sheet = screen.getByRole('dialog', { name: 'Cena de prueba' })
    expect(within(sheet).getByRole('button', { name: /12 dic/ })).toHaveTextContent('$100.00')
    expect(within(sheet).queryByRole('button', { name: 'Borrar deuda' })).toBeNull()
    await user.click(within(sheet).getByRole('button', { name: 'Ver gasto original' }))
    expect(openTransactionSheet).toHaveBeenCalledWith(transactions.get('tx-dinner'))
  })

  it('deletes a debt noted by hand only when it has no payments', async () => {
    const user = setup('/mas/personas/ana')
    await user.click(screen.getByRole('button', { name: /Préstamo de antes/ }))
    const sheet = screen.getByRole('dialog', { name: 'Préstamo de antes' })
    expect(within(sheet).getByText('Sin pagos todavía')).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Borrar deuda' })).toBeEnabled()
    expect(within(sheet).getByRole('button', { name: 'Editar deuda' })).toBeInTheDocument()
  })

  it('notes a new debt in a sheet', async () => {
    const user = setup('/mas/personas/ana')
    await user.click(screen.getByRole('button', { name: 'Anotar deuda' }))
    expect(screen.getByRole('dialog', { name: 'Anotar deuda' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Te debe' })).toHaveAttribute('aria-checked', 'true')
  })

  it('says when they are even', () => {
    debts = []
    setup('/mas/personas/beto')
    expect(screen.getByText('Están a mano')).toBeInTheDocument()
    expect(screen.getByText('Sin deudas con Persona Dos.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Compartir resumen' })).toBeNull()
  })

  describe('share what they owe you', () => {
    afterEach(() => vi.unstubAllGlobals())

    const message = [
      'Hola Persona Uno 👋 Te paso el resumen de lo que tenemos pendiente:',
      '· Préstamo de antes (2 nov): $300.00',
      '· Cena de prueba (10 dic): $300.00 (ya me diste $100.00, faltan $200.00)',
      '· Menos lo que yo te debo: -$200.00',
      'Total: $300.00',
    ].join('\n')

    it('opens the message, editable, and shares it', async () => {
      const share = vi.fn().mockResolvedValue(undefined)
      const user = setup('/mas/personas/ana')
      vi.stubGlobal('navigator', { ...navigator, share })
      await user.click(screen.getByRole('button', { name: 'Compartir resumen' }))
      const sheet = screen.getByRole('dialog', { name: 'Compartir resumen' })
      const text = within(sheet).getByRole('textbox', { name: 'Mensaje' })
      expect(text).toHaveValue(message)
      await user.type(text, ' Gracias')
      await user.click(within(sheet).getByRole('button', { name: 'Compartir' }))
      expect(share).toHaveBeenCalledWith({ text: `${message} Gracias` })
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Compartir resumen' })).toBeNull())
    })

    it('copies and says so when there is no share sheet', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined)
      // After setup: user-event puts its own clipboard on navigator.
      const user = setup('/mas/personas/ana')
      vi.stubGlobal('navigator', { ...navigator, share: undefined, clipboard: { writeText } })
      await user.click(screen.getByRole('button', { name: 'Compartir resumen' }))
      await user.click(screen.getByRole('button', { name: 'Compartir' }))
      expect(writeText).toHaveBeenCalledWith(message)
      expect(screen.getByRole('status')).toHaveTextContent('Copiado')
    })

    it('keeps the sheet open when the share sheet is closed', async () => {
      const user = setup('/mas/personas/ana')
      vi.stubGlobal('navigator', {
        ...navigator,
        share: vi.fn().mockRejectedValue(new DOMException('cerrada', 'AbortError')),
      })
      await user.click(screen.getByRole('button', { name: 'Compartir resumen' }))
      await user.click(screen.getByRole('button', { name: 'Compartir' }))
      expect(screen.getByRole('dialog', { name: 'Compartir resumen' })).toBeInTheDocument()
      expect(screen.queryByRole('status')).toBeNull()
    })

    it('is not offered when you are the one who owes', () => {
      setup('/mas/personas/caro')
      expect(screen.getByText('Le debes', { selector: '.hero-label' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Compartir resumen' })).toBeNull()
    })
  })
})

describe('PersonFormScreen', () => {
  it('creates a person and opens it', async () => {
    savePerson.mockImplementation((_input, { onSuccess }) => onSuccess('nueva-id'))
    const user = setup('/mas/personas/nueva')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe un nombre.')
    await user.type(screen.getByRole('textbox', { name: 'Nombre' }), 'Persona Cuatro')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(savePerson.mock.calls[0][0]).toEqual({ id: undefined, name: 'Persona Cuatro' })
    expect(screen.getByTestId('where')).toHaveTextContent('/mas/personas/nueva-id')
  })

  it('archives a person', async () => {
    const user = setup('/mas/personas/ana/editar')
    await user.click(screen.getByRole('button', { name: 'Archivar' }))
    expect(setArchived.mock.calls[0][0]).toEqual({ id: 'ana', archived: true })
  })

  it('lists and forgets remembered senders', async () => {
    senders = [
      { user_id: 'u', sender_key: 'remitente de prueba', person_id: 'ana', created_at: NOW },
      { user_id: 'u', sender_key: 'otro remitente', person_id: 'beto', created_at: NOW },
    ]
    const user = setup('/mas/personas/ana/editar')
    expect(screen.queryByText('otro remitente')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Olvidar remitente de prueba' }))
    expect(forgetSender).toHaveBeenCalledWith('remitente de prueba')
  })
})
