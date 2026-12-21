import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { TransactionFilters } from '../data/transactions'
import { TransactionSheetContext } from '../features/transactions/sheetContext'
import type { Account, Category, Transaction } from '../lib/types'
import { fakeHoldTimers, holdFor } from '../test/hold'
import { TransactionsScreen } from './TransactionsScreen'

// Fake test data only.
const categories = [
  { id: 'cat-food', name: 'Comida', kind: 'expense', is_refund: false, archived: false },
  { id: 'cat-salary', name: 'Sueldo', kind: 'income', is_refund: false, archived: false },
  { id: 'cat-refund', name: 'Reembolso', kind: 'income', is_refund: true, archived: false },
] as Category[]
const accounts = [
  { id: 'acc-1', type: 'credit', name: 'Tarjeta Azul', archived: false, last_four: ['1111'] },
  { id: 'acc-2', type: 'debit', name: 'Nómina', archived: false, last_four: [] },
] as unknown as Account[]

const tx = (id: string, extra: Partial<Transaction>): Transaction =>
  ({
    id,
    type: 'expense',
    amount_cents: 10000,
    occurred_on: '2026-12-10',
    account_id: 'acc-1',
    to_account_id: null,
    category_id: 'cat-food',
    description: `Compra ${id}`,
    note: null,
    budget_month: null,
    refund_splits: [],
    ...extra,
  }) as Transaction

let rows: Transaction[] = []
const useTransactions = vi.fn((filters: TransactionFilters) => {
  void filters
  return { isPending: false, error: null, data: rows, refetch: vi.fn() }
})
const saveTransaction = vi.fn()
const deleteTransaction = vi.fn()

vi.mock('../data/transactions', () => ({
  useTransactions: (filters: TransactionFilters) => useTransactions(filters),
  useRecentCategoryIds: () => ({ data: [] }),
  useSaveTransaction: () => ({ mutateAsync: saveTransaction }),
  useDeleteTransaction: () => ({ mutateAsync: deleteTransaction }),
}))

vi.mock('../data/totals', () => ({
  useMonthsWithData: () => ({ data: undefined }),
  useMonthRange: () => ({ min: '2026-10', max: '2026-12' }),
}))

vi.mock('../data/lookups', () => ({
  useLookups: () => ({
    accounts: { data: accounts },
    categories: { data: categories },
    accountsById: new Map(accounts.map((a) => [a.id, a])),
    categoriesById: new Map(categories.map((c) => [c.id, c])),
  }),
}))

function setup(url = '/movimientos?mes=2026-12') {
  render(
    <MemoryRouter initialEntries={[url]}>
      <TransactionSheetContext.Provider value={{ openTransactionSheet: vi.fn() }}>
        <TransactionsScreen />
      </TransactionSheetContext.Provider>
    </MemoryRouter>,
  )
  return userEvent.setup()
}

const lastFilters = () => useTransactions.mock.calls.at(-1)![0]

async function openFilters(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getAllByRole('button', { name: /^Filtros/ })[0])
  return screen.getByRole('dialog', { name: 'Filtros' })
}

describe('TransactionsScreen filters', () => {
  beforeEach(() => {
    rows = []
    useTransactions.mockClear()
  })

  it('shows every kind by default, without chips', async () => {
    const user = setup()
    expect(screen.queryByRole('group', { name: 'Filtros activos' })).toBeNull()
    const sheet = await openFilters(user)
    expect(within(sheet).getByRole('radio', { name: 'Todos' })).toHaveAttribute('aria-checked', 'true')
    expect(within(sheet).getByRole('button', { name: 'Limpiar' })).toBeDisabled()
    expect(lastFilters().kind).toBeUndefined()
    // The kind is no longer on the screen itself.
    expect(screen.getAllByRole('radiogroup', { name: 'Tipo de movimiento' })).toHaveLength(1)
  })

  it.each([
    ['Gastos', 'expense', undefined],
    ['Ingresos', 'income', ['cat-refund']],
    ['Reembolsos', 'refund', ['cat-refund']],
    ['Transferencias', 'transfer', undefined],
  ])('filters by %s live, with a chip', async (label, kind, refundIds) => {
    const user = setup()
    const sheet = await openFilters(user)
    await user.click(within(sheet).getByRole('radio', { name: label }))
    expect(lastFilters()).toMatchObject({ month: '2026-12', kind, refundCategoryIds: refundIds })
    await user.click(within(sheet).getByRole('button', { name: 'Listo' }))
    expect(screen.getByRole('button', { name: `Quitar filtro: ${label}` })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Filtros, 1 activo' })[0]).toBeInTheDocument()
  })

  it('reads the kind and the account from the link', () => {
    setup('/movimientos?mes=2026-12&tipo=reembolsos&cuenta=acc-1')
    expect(lastFilters()).toMatchObject({ kind: 'refund', accountIds: ['acc-1'] })
    const chips = screen.getByRole('group', { name: 'Filtros activos' })
    expect(within(chips).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Crédito',
      'Reembolsos',
    ])
  })

  it('chooses several accounts and categories', async () => {
    const user = setup()
    const sheet = await openFilters(user)
    await user.click(within(sheet).getByRole('button', { name: /Tarjeta Azul/ }))
    await user.click(within(sheet).getByRole('button', { name: /Nómina/ }))
    expect(within(sheet).getByRole('button', { name: /Tarjeta Azul/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    const income = within(sheet).getByRole('region', { name: 'Categorías de ingreso' })
    expect(within(income).getAllByRole('checkbox').map((o) => o.textContent)).toEqual([
      'Reembolso',
      'Sueldo',
    ])
    await user.click(within(sheet).getByRole('checkbox', { name: 'Comida' }))
    await user.click(within(sheet).getByRole('checkbox', { name: 'Sueldo' }))
    expect(within(sheet).getByRole('checkbox', { name: 'Comida' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    expect(lastFilters()).toMatchObject({
      accountIds: ['acc-1', 'acc-2'],
      categoryIds: ['cat-food', 'cat-salary'],
    })

    await user.click(within(sheet).getByRole('button', { name: 'Limpiar' }))
    expect(lastFilters()).toMatchObject({ accountIds: [], categoryIds: [] })
  })

  it('removes a filter from its chip and keeps the month', async () => {
    const user = setup('/movimientos?mes=2026-12&categoria=cat-food,cat-salary')
    await user.click(screen.getByRole('button', { name: 'Mes anterior' }))
    await user.click(screen.getByRole('button', { name: 'Quitar filtro: Comida' }))
    expect(lastFilters()).toMatchObject({ month: '2026-11', categoryIds: ['cat-salary'] })
  })

  it('offers to clear filters that leave nothing', async () => {
    const user = setup('/movimientos?mes=2026-12&tipo=gastos')
    expect(screen.getByText('Ningún movimiento con estos filtros')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
    expect(lastFilters().kind).toBeUndefined()
    expect(screen.queryByRole('group', { name: 'Filtros activos' })).toBeNull()
    expect(screen.getByText('No hay movimientos en este mes.')).toBeInTheDocument()
  })
})

describe('TransactionsScreen selection mode', () => {
  beforeEach(() => {
    rows = [tx('a', {}), tx('b', {}), tx('c', { type: 'income', category_id: 'cat-salary' })]
    saveTransaction.mockReset().mockResolvedValue(undefined)
    deleteTransaction.mockReset().mockResolvedValue(undefined)
  })

  async function select(user: ReturnType<typeof userEvent.setup>, ...names: string[]) {
    await user.click(screen.getByRole('button', { name: 'Seleccionar' }))
    for (const name of names) await user.click(screen.getByRole('button', { name: new RegExp(name) }))
  }

  it('toggles rows and counts them in the title', async () => {
    const user = setup()
    await select(user, 'Compra a', 'Compra b')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('2 seleccionados')
    expect(screen.getByRole('button', { name: /Compra a/ })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: /Compra a/ }))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('1 seleccionado')
    await user.click(screen.getByRole('button', { name: 'Listo' }))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Movimientos')
    expect(screen.queryByRole('region', { name: 'Acciones de la selección' })).toBeNull()
  })

  it('changes the category of expenses only', async () => {
    const user = setup()
    await select(user, 'Compra a', 'Compra c')
    const bar = screen.getByRole('region', { name: 'Acciones de la selección' })
    expect(within(bar).getByRole('button', { name: 'Cambiar categoría' })).toBeDisabled()
    expect(bar).toHaveTextContent('Elige solo gastos o solo ingresos.')

    await user.click(screen.getByRole('button', { name: /Compra c/ }))
    await user.click(screen.getByRole('button', { name: /Compra b/ }))
    await user.click(within(bar).getByRole('button', { name: 'Cambiar categoría' }))
    const sheet = screen.getByRole('dialog', { name: 'Categoría de 2 movimientos' })
    expect(within(sheet).getAllByRole('option').map((o) => o.textContent)).toEqual(['Comida'])
    await user.click(within(sheet).getByRole('option', { name: 'Comida' }))

    expect(saveTransaction).toHaveBeenCalledTimes(2)
    expect(saveTransaction.mock.calls.map(([arg]) => arg.id)).toEqual(['a', 'b'])
    expect(saveTransaction.mock.calls[0][0].input).toMatchObject({ category_id: 'cat-food' })
    // All saved: selection mode ends.
    expect(await screen.findByRole('heading', { level: 1, name: 'Movimientos' })).toBeInTheDocument()
  })

  it('deletes after a hold and keeps the failed ones selected', async () => {
    deleteTransaction.mockImplementation(async (id: string) => {
      if (id === 'b') throw new Error('offline')
    })
    const user = setup()
    await select(user, 'Compra a', 'Compra b')
    fakeHoldTimers()
    try {
      const button = screen.getByRole('button', { name: 'Borrar (2)' })
      holdFor(button, 100)
      expect(deleteTransaction).not.toHaveBeenCalled()
      expect(screen.getByRole('region', { name: 'Acciones de la selección' })).toHaveTextContent(
        'Mantén presionado para borrar.',
      )
      holdFor(button, 700)
      await act(async () => {})
    } finally {
      vi.useRealTimers()
    }
    expect(deleteTransaction.mock.calls.map(([id]) => id)).toEqual(['a', 'b'])
    const bar = screen.getByRole('region', { name: 'Acciones de la selección' })
    expect(bar).toHaveTextContent('No se pudo borrar 1 movimiento')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('1 seleccionado')
  })
})

describe('month limits', () => {
  it('stops at the current month and at the oldest movement month', async () => {
    rows = []
    setup('/movimientos?mes=2026-12')
    expect(screen.getByRole('button', { name: 'Mes siguiente' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Mes anterior' })).toBeEnabled()
  })

  it('disables the previous arrow at the oldest month', () => {
    rows = []
    setup('/movimientos?mes=2026-10')
    expect(screen.getByRole('button', { name: 'Mes anterior' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Mes siguiente' })).toBeEnabled()
  })
})
