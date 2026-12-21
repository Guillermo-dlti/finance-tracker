import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TransactionSheetContext } from '../features/transactions/sheetContext'
import type { Account, Category, Transaction } from '../lib/types'
import { AccountDetailScreen } from './AccountDetailScreen'

// Fake test data only.
const categories = [
  { id: 'cat-food', name: 'Comida', kind: 'expense', is_refund: false },
  { id: 'cat-salary', name: 'Sueldo', kind: 'income', is_refund: false },
  { id: 'cat-refund', name: 'Reembolso', kind: 'income', is_refund: true },
] as Category[]
const accounts = [
  { id: 'acc-debit', type: 'debit', name: 'Nómina', archived: false, last_four: [], statement_day: null },
  { id: 'acc-credit', type: 'credit', name: 'Tarjeta Azul', archived: false, last_four: ['1111'], statement_day: 10 },
] as unknown as Account[]

const tx = (id: string, extra: Partial<Transaction>): Transaction =>
  ({
    id,
    type: 'expense',
    amount_cents: 10000,
    occurred_on: '2026-12-10',
    account_id: 'acc-debit',
    to_account_id: null,
    category_id: 'cat-food',
    description: `Compra ${id}`,
    note: null,
    budget_month: null,
    refund_splits: [],
    status: 'confirmed',
    ...extra,
  }) as Transaction

const byAccount: Record<string, Transaction[]> = {
  'acc-debit': [
    tx('a', { amount_cents: 120_000, description: 'Super demo' }),
    tx('b', { amount_cents: 311_220, description: 'Renta demo' }),
    tx('c', { type: 'income', amount_cents: 500_000, category_id: 'cat-salary', description: 'Sueldo demo' }),
  ],
  'acc-credit': [
    tx('d', { account_id: 'acc-credit', amount_cents: 80_000, description: 'Cine demo' }),
    tx('e', { type: 'transfer', account_id: 'acc-debit', to_account_id: 'acc-credit', amount_cents: 250_000, category_id: null, description: 'Pago demo' }),
    tx('f', { type: 'income', account_id: 'acc-credit', amount_cents: 40_000, category_id: 'cat-refund', description: 'Abono demo' }),
  ],
}

vi.mock('../data/transactions', () => ({
  useTransactions: ({ accountIds }: { accountIds: string[] }) => ({
    isPending: false,
    error: null,
    data: byAccount[accountIds[0]] ?? [],
    refetch: vi.fn(),
  }),
  useAccountTransactionsSince: () => ({ isPending: false, error: null, data: [], refetch: vi.fn() }),
}))
vi.mock('../data/accounts', () => ({ useAccountBalances: () => ({ data: new Map() }) }))
vi.mock('../data/lookups', () => ({
  useLookups: () => ({
    accounts: { data: accounts, isPending: false, error: null },
    categories: { data: categories },
    accountsById: new Map(accounts.map((a) => [a.id, a])),
    categoriesById: new Map(categories.map((c) => [c.id, c])),
  }),
}))

function Where() {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <output data-testid="where">{pathname + search}</output>
      <button onClick={() => navigate('/cuentas/acc-credit')}>ir a crédito</button>
    </>
  )
}

function setup(id = 'acc-debit') {
  render(
    <MemoryRouter initialEntries={[`/cuentas/${id}`]}>
      <TransactionSheetContext.Provider value={{ openTransactionSheet: vi.fn() }}>
        <Where />
        <Routes>
          <Route path="/cuentas/:accountId" element={<AccountDetailScreen />} />
          <Route path="/movimientos" element={<p>Movimientos</p>} />
        </Routes>
      </TransactionSheetContext.Provider>
    </MemoryRouter>,
  )
  return userEvent.setup()
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 21, 12))
})
afterEach(() => vi.useRealTimers())

describe('type filter in the account detail', () => {
  it('starts on Todos with every movement and no total line', () => {
    setup()
    expect(screen.getByText('Super demo')).toBeInTheDocument()
    expect(screen.getByText('Sueldo demo')).toBeInTheDocument()
    expect(screen.queryByText(/en diciembre:/)).toBeNull()
  })

  it('Gastos filters live and totals the expenses of the month', async () => {
    const user = setup()
    await user.click(screen.getByRole('radio', { name: 'Gastos' }))
    expect(screen.getByText('Super demo')).toBeInTheDocument()
    expect(screen.queryByText('Sueldo demo')).toBeNull()
    expect(screen.getByText('Gastos en diciembre: $4,312.20')).toBeInTheDocument()
  })

  it('Ingresos on a debit account totals the incomes', async () => {
    const user = setup()
    await user.click(screen.getByRole('radio', { name: 'Ingresos' }))
    expect(screen.queryByText('Super demo')).toBeNull()
    expect(screen.getByText('Ingresos en diciembre: $5,000.00')).toBeInTheDocument()
  })

  it('on a credit card the third option is Pagos, with payments and refunds', async () => {
    const user = setup('acc-credit')
    expect(screen.queryByRole('radio', { name: 'Ingresos' })).toBeNull()
    await user.click(screen.getByRole('radio', { name: 'Pagos' }))
    expect(screen.getByText('Pago demo')).toBeInTheDocument()
    expect(screen.getByText('Abono demo')).toBeInTheDocument()
    expect(screen.queryByText('Cine demo')).toBeNull()
    expect(screen.getByText('Pagos en diciembre: $2,900.00')).toBeInTheDocument()
  })

  it('"Ver todos" carries the account and the chosen type', async () => {
    const user = setup()
    expect(screen.getByRole('link', { name: 'Ver todos' })).toHaveAttribute('href', '/movimientos?cuenta=acc-debit')
    await user.click(screen.getByRole('radio', { name: 'Gastos' }))
    await user.click(screen.getByRole('link', { name: 'Ver todos' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/movimientos?cuenta=acc-debit&tipo=gastos')
  })

  it('goes back to Todos on another account', async () => {
    const user = setup()
    await user.click(screen.getByRole('radio', { name: 'Gastos' }))
    await user.click(screen.getByRole('button', { name: 'ir a crédito' }))
    expect(screen.getByRole('radio', { name: 'Todos' })).toBeChecked()
    expect(screen.getByText('Pago demo')).toBeInTheDocument()
  })

  it('shows the empty state of the option', async () => {
    byAccount['acc-debit'] = [tx('a', { description: 'Super demo' })]
    const user = setup()
    await user.click(screen.getByRole('radio', { name: 'Ingresos' }))
    expect(screen.getByText('Sin ingresos en diciembre')).toBeInTheDocument()
    // The empty message says it all: no "$0.00" line.
    expect(screen.queryByText(/en diciembre:/)).toBeNull()
  })
})
