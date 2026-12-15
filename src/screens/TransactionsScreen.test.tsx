import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { TransactionFilters } from '../data/transactions'
import { TransactionSheetContext } from '../features/transactions/sheetContext'
import type { Category } from '../lib/types'
import { TransactionsScreen } from './TransactionsScreen'

// Fake test data only.
const categories = [
  { id: 'cat-food', name: 'Comida', kind: 'expense', is_refund: false, archived: false },
  { id: 'cat-salary', name: 'Sueldo', kind: 'income', is_refund: false, archived: false },
  { id: 'cat-refund', name: 'Reembolso', kind: 'income', is_refund: true, archived: false },
] as Category[]

const useTransactions = vi.fn((filters: TransactionFilters) => {
  void filters
  return { isPending: false, error: null, data: [], refetch: vi.fn() }
})

vi.mock('../data/transactions', () => ({
  useTransactions: (filters: TransactionFilters) => useTransactions(filters),
  useRecentCategoryIds: () => ({ data: [] }),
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
  beforeEach(() => useTransactions.mockClear())

  it('shows every kind by default', () => {
    setup()
    expect(screen.getByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'true')
    expect(lastFilters().kind).toBeUndefined()
  })

  it.each([
    ['Gastos', 'expense', undefined],
    ['Ingresos', 'income', ['cat-refund']],
    ['Reembolsos', 'refund', ['cat-refund']],
    ['Transferencias', 'transfer', undefined],
  ])('filters by %s', async (label, kind, refundIds) => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: label }))
    expect(screen.getByRole('button', { name: label })).toHaveAttribute('aria-pressed', 'true')
    expect(lastFilters()).toMatchObject({ month: '2026-12', kind, refundCategoryIds: refundIds })
  })

  it('reads the kind from the link', () => {
    setup('/movimientos?mes=2026-12&tipo=reembolsos')
    expect(screen.getByRole('button', { name: 'Reembolsos' })).toHaveAttribute('aria-pressed', 'true')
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
    fireEvent.change(screen.getByLabelText('Mes'), { target: { value: '2026-11' } })
    expect(lastFilters()).toMatchObject({ month: '2026-11', categoryId: 'cat-food' })
    expect(screen.getByRole('button', { name: 'Categoría: Comida' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Categoría: Comida' }))
    await user.click(screen.getAllByRole('option', { name: 'Todas las categorías' })[0])
    expect(lastFilters().categoryId).toBeUndefined()
  })
})
