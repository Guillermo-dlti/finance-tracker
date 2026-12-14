import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { categoryBreakdown, type CategoryCosts } from '../../lib/budget'
import type { Category } from '../../lib/types'
import { SpendingList } from './SpendingList'

// Fake test data only.
const category = (id: string, name: string, color: string): Category =>
  ({ id, name, icon: '📦', color, kind: 'expense', archived: false }) as Category

const categoriesById = new Map([
  ['a', category('a', 'Casa', '#74289f')],
  ['b', category('b', 'Comida', '#ed990e')],
  ['c', category('c', 'Súper', '#139948')],
  ['d', category('d', 'Gasolina', '#45c1d4')],
  ['e', category('e', 'Regalos', '#ab6595')],
])

const cost = (categoryId: string, spentCents: number, refundedCents = 0) => ({
  categoryId,
  spentCents,
  refundedCents,
  costCents: spentCents - refundedCents,
})

const costs: CategoryCosts = {
  categories: [cost('a', 1_200_000), cost('b', 495_000, 75_000), cost('c', 210_000), cost('d', 100_000), cost('e', 70_000)],
  unassignedRefundCents: 50_000,
}

const clean = (s: string | null | undefined) => s?.replace(/\s/g, ' ')

function setup(data = costs) {
  render(
    <MemoryRouter>
      <SpendingList breakdown={categoryBreakdown(data)} month="2026-12" categoriesById={categoriesById} />
    </MemoryRouter>,
  )
  return userEvent.setup()
}

describe('SpendingList', () => {
  it('lists the top categories by cost, with the refund equation when there was one', () => {
    setup()
    const links = screen.getAllByRole('link').slice(0, 3)
    expect(links.map((l) => clean(l.textContent))).toEqual([
      '📦 Casa$12,000.00›',
      '📦 Comida$4,950.00 − $750.00 = $4,200.00›',
      '📦 Súper$2,100.00›',
    ])
  })

  it('each category opens its transactions of the month', () => {
    setup()
    expect(screen.getByRole('link', { name: /Comida/ })).toHaveAttribute(
      'href',
      '/movimientos?mes=2026-12&categoria=b',
    )
  })

  it('uses the category color, as in the bar', () => {
    setup()
    const swatch = screen.getByRole('link', { name: /Casa/ }).querySelector<HTMLElement>('.spending-list__swatch')!
    expect(swatch.style.background).toBe('rgb(116, 40, 159)')
  })

  it('"Otras" expands to show the rest', async () => {
    const user = setup()
    const others = screen.getByText('Otras (2)').closest('details')!
    expect(others).not.toHaveAttribute('open')
    expect(clean(others.querySelector('summary')!.textContent)).toContain('$1,700.00')
    await user.click(screen.getByText('Otras (2)'))
    expect(others).toHaveAttribute('open')
    expect(within(others).getByRole('link', { name: /Gasolina/ })).toHaveAttribute(
      'href',
      '/movimientos?mes=2026-12&categoria=d',
    )
  })

  it('ends with the refunds that were not split', () => {
    setup()
    expect(clean(screen.getByText(/Reembolsos sin asignar/).textContent)).toContain(
      'Reembolsos sin asignar: −$500.00 (ya restados de lo que te costó).',
    )
  })

  it('says when there is nothing yet', () => {
    setup({ categories: [], unassignedRefundCents: 0 })
    expect(screen.getByText('Todavía no hay gastos este mes.')).toBeInTheDocument()
  })
})
