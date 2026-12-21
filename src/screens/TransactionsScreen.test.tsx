import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { TransactionFilters } from '../data/transactions'
import { TransactionSheetContext } from '../features/transactions/sheetContext'
import type { Category, Transaction } from '../lib/types'
import { fakeHoldTimers, holdFor } from '../test/hold'
import { TransactionsScreen } from './TransactionsScreen'

// Fake test data only.
const categories = [
  { id: 'cat-food', name: 'Comida', kind: 'expense', is_refund: false, archived: false },
  { id: 'cat-salary', name: 'Sueldo', kind: 'income', is_refund: false, archived: false },
  { id: 'cat-refund', name: 'Reembolso', kind: 'income', is_refund: true, archived: false },
] as Category[]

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
}))

vi.mock('../data/lookups', () => ({
  useLookups: () => ({
    accounts: { data: [] },
    categories: { data: categories },
    accountsById: new Map(),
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

describe('TransactionsScreen type filter', () => {
  beforeEach(() => {
    rows = []
    useTransactions.mockClear()
  })

  it('shows every kind by default', () => {
    setup()
    expect(screen.getByRole('radio', { name: 'Todos' })).toHaveAttribute('aria-checked', 'true')
    expect(lastFilters().kind).toBeUndefined()
  })

  it.each([
    ['Gastos', 'expense', undefined],
    ['Ingresos', 'income', ['cat-refund']],
    ['Reembolsos', 'refund', ['cat-refund']],
    ['Transferencias', 'transfer', undefined],
  ])('filters by %s', async (label, kind, refundIds) => {
    const user = setup()
    await user.click(screen.getByRole('radio', { name: label }))
    expect(screen.getByRole('radio', { name: label })).toHaveAttribute('aria-checked', 'true')
    expect(lastFilters()).toMatchObject({ month: '2026-12', kind, refundCategoryIds: refundIds })
  })

  it('reads the kind from the link', () => {
    setup('/movimientos?mes=2026-12&tipo=reembolsos')
    expect(screen.getByRole('radio', { name: 'Reembolsos' })).toHaveAttribute('aria-checked', 'true')
    expect(lastFilters().kind).toBe('refund')
  })

  it('filters with the month and category pills', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Categoría: Categoría' }))
    const sheet = screen.getByRole('dialog', { name: 'Categoría' })
    expect(within(sheet).getByRole('option', { name: 'Todas las categorías' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(within(within(sheet).getByRole('listbox', { name: 'Ingresos' })).getAllByRole('option').map((o) => o.textContent)).toEqual(['Reembolso', 'Sueldo'])
    await user.click(within(sheet).getByRole('option', { name: 'Comida' }))
    await user.click(screen.getByRole('button', { name: 'Mes anterior' }))
    expect(lastFilters()).toMatchObject({ month: '2026-11', categoryId: 'cat-food' })
    expect(screen.getByRole('button', { name: 'Categoría: Comida' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Categoría: Comida' }))
    await user.click(screen.getAllByRole('option', { name: 'Todas las categorías' })[0])
    expect(lastFilters().categoryId).toBeUndefined()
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
