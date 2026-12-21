import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BudgetConfig, MonthlyTotal } from '../lib/budget'
import type { Category } from '../lib/types'
import { BudgetScreen } from './BudgetScreen'

// Invented data only. Today is December 14, 2026.
const category = (id: string, name: string, extra: Partial<Category> = {}) =>
  ({
    id,
    name,
    kind: 'expense',
    is_fixed: false,
    is_refund: false,
    archived: false,
    sort_order: 0,
    ...extra,
  }) as Category
const categories = [
  category('cat-rent', 'Renta', { is_fixed: true, sort_order: 1 }),
  category('cat-gym', 'Gimnasio', { is_fixed: true, sort_order: 2 }),
  category('cat-food', 'Comida'),
  category('cat-salary', 'Sueldo', { kind: 'income' }),
]

const config = (month: string): BudgetConfig => ({
  month,
  savingsPct: 20,
  sources: [{ name: 'Sueldo', amountCents: 3_000_000 }], // Puedes gastar $24,000
  limits: [
    { categoryId: 'cat-rent', limitCents: 1_000_000 },
    { categoryId: 'cat-gym', limitCents: 50_000 },
  ],
})
const configs = new Map([
  ['2026-10', config('2026-10')],
  ['2026-12', config('2026-12')],
])

const total = (
  month: string,
  type: MonthlyTotal['type'],
  totalCents: number,
  categoryId: string | null,
): MonthlyTotal => ({ month, type, accountId: 'acc-1', categoryId, totalCents })
const totals = [
  // October: the gym was charged, the rent never was.
  total('2026-10', 'income', 3_000_000, 'cat-salary'),
  total('2026-10', 'expense', 50_000, 'cat-gym'),
  total('2026-10', 'expense', 1_150_000, 'cat-food'),
  // September: no budget, but some spending.
  total('2026-09', 'expense', 80_000, 'cat-food'),
  total('2026-09', 'refund', 5_000, 'cat-food'),
  // December, the current month: nothing fixed charged yet.
  total('2026-12', 'expense', 400_000, 'cat-food'),
]

const done = <T,>(data: T) => ({ data, error: null, isPending: false, refetch: vi.fn() })

vi.mock('../data/budget', () => ({
  useBudgetMonth: (month: string) => done(configs.get(month) ?? null),
  useBudgetYear: () => done([...configs.values()]),
}))

vi.mock('../data/totals', () => ({
  useMonthlyTotals: () => done(totals),
  useMonthRange: () => ({ min: '2026-08', max: '2026-12' }),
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

vi.mock('../features/charts/BudgetCharts', () => ({
  BudgetCharts: () => null,
  TREND_MONTHS: 6,
}))

function setup(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <BudgetScreen />
    </MemoryRouter>,
  )
}

const hero = (container: HTMLElement) => within(container.querySelector<HTMLElement>('.budget-hero')!)
// Gastos fijos comes before "En qué se fue", which may repeat the name.
const fixedRow = (name: string) => screen.getAllByText(name)[0].closest<HTMLElement>('.row')!
const ticketValue = (label: string) => screen.getByText(label).nextElementSibling?.textContent

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 14, 12))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('BudgetScreen · Resumen', () => {
  it('the current month stays as it was: editable, what is left and fixed still to charge', () => {
    const { container } = setup('/presupuesto')
    expect(screen.getByRole('link', { name: 'Editar' })).toBeInTheDocument()
    expect(hero(container).getByText('Te quedan')).toBeInTheDocument()
    // $24,000 − $4,000 − fixed to charge $10,500 = $9,500, over 18 days.
    expect(hero(container).getByText('$9,500.00')).toBeInTheDocument()
    expect(hero(container).getByText('$527.77 por día · 18 días restantes')).toBeInTheDocument()
    expect(screen.getByText('Lo que llevas')).toBeInTheDocument()
    expect(within(fixedRow('Renta')).getByText('Por cargar')).toBeInTheDocument()
    expect(within(fixedRow('Renta')).getByText('$10,000.00')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mes siguiente' })).toBeDisabled()
    expect(screen.getByText(/En 2026 llevas/)).toBeInTheDocument()
  })

  it('a past month with a budget is read-only and shows how it ended', () => {
    const { container } = setup('/presupuesto?mes=2026-10')
    expect(screen.queryByRole('link', { name: 'Editar' })).not.toBeInTheDocument()
    // Te costó $12,000 of $24,000.
    expect(hero(container).getByText('Ahorraste')).toBeInTheDocument()
    expect(hero(container).getByText('$12,000.00')).toBeInTheDocument()
    expect(hero(container).getByText('50% del presupuesto')).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/por día|Vs\. ritmo|Llevas el/)
    expect(screen.getByText('Lo que gastaste')).toBeInTheDocument()
    expect(ticketValue('Te costó')).toBe('$12,000.00')
  })

  it('in a past month, a fixed expense never charged says so and sets nothing aside', () => {
    setup('/presupuesto?mes=2026-10')
    expect(within(fixedRow('Renta')).getByText('No se cargó')).toBeInTheDocument()
    expect(within(fixedRow('Renta')).getByText('$0.00')).toBeInTheDocument()
    expect(within(fixedRow('Gimnasio')).getByText('Ya cargado')).toBeInTheDocument()
    // $24,000 − only the gym ($500).
    expect(within(fixedRow('Libre para lo demás')).getByText('$23,500.00')).toBeInTheDocument()
    expect(screen.queryByText(/Por cargar/)).not.toBeInTheDocument()
  })

  it('a past month passed the budget says by how much, in coral', () => {
    totals.push(total('2026-10', 'expense', 1_500_000, 'cat-food'))
    try {
      const { container } = setup('/presupuesto?mes=2026-10')
      expect(hero(container).getByText('Te pasaste')).toBeInTheDocument()
      expect(hero(container).getByText('$3,000.00')).toHaveClass('over')
      expect(hero(container).getByText('113% del presupuesto')).toBeInTheDocument()
    } finally {
      totals.pop()
    }
  })

  it('a past month without a budget says so and shows what it cost', () => {
    setup('/presupuesto?mes=2026-09')
    expect(screen.getByText('No tenías presupuesto en septiembre de 2026.')).toBeInTheDocument()
    expect(screen.getByText('Lo que te costó')).toBeInTheDocument()
    expect(ticketValue('Te costó')).toBe('$750.00')
    expect(screen.getByText('En qué se fue')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Editar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Configurar presupuesto' })).not.toBeInTheDocument()
  })

  it('a past month without a budget nor spending says only that', () => {
    setup('/presupuesto?mes=2026-08')
    expect(screen.getByText('No tenías presupuesto en agosto de 2026.')).toBeInTheDocument()
    expect(screen.getByText('Tampoco hubo gastos ese mes.')).toBeInTheDocument()
    expect(screen.queryByText('Lo que te costó')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mes anterior' })).toBeDisabled()
  })

  it('a month ahead of today or malformed opens the current month', () => {
    const { container } = setup('/presupuesto?mes=2027-02')
    expect(hero(container).getByText('Te quedan')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Editar' })).toBeInTheDocument()
  })
})
