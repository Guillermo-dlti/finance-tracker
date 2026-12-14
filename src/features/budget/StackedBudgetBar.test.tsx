import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { stackedBar, type CategoryCosts, type FixedSummary } from '../../lib/budget'
import type { Category } from '../../lib/types'
import { SegmentDetail } from './SegmentDetail'
import { StackedBudgetBar } from './StackedBudgetBar'

// Fake test data only.
const category = (id: string, name: string, color: string): Category =>
  ({ id, name, icon: '📦', color, kind: 'expense', archived: false }) as Category

const categoriesById = new Map([
  ['cat-rent', category('cat-rent', 'Casa', '#9333ea')],
  ['cat-food', category('cat-food', 'Comida', '#ea580c')],
])

const costs: CategoryCosts = {
  categories: [
    { categoryId: 'cat-rent', spentCents: 1_200_000, refundedCents: 0, costCents: 1_200_000 },
    { categoryId: 'cat-food', spentCents: 495_000, refundedCents: 75_000, costCents: 420_000 },
  ],
  unassignedRefundCents: 50_000,
}

const fixed: FixedSummary = {
  items: [
    { categoryId: 'cat-rent', plannedCents: 1_200_000, costCents: 1_200_000, reservedCents: 1_200_000, pendingCents: 0 },
  ],
  totalCents: 1_200_000,
  pendingCents: 0,
}

const clean = (s: string | null | undefined) => s?.replace(/\s/g, ' ')

function Budget({ budgetCents = 3_200_000 }: { budgetCents?: number }) {
  const [selected, setSelected] = useState<string | null>(null)
  const bar = stackedBar(costs, budgetCents, 0)
  return (
    <MemoryRouter>
      <StackedBudgetBar
        bar={bar}
        categoriesById={categoriesById}
        selected={selected}
        onSelect={setSelected}
        label="Resumen"
      />
      {selected && (
        <SegmentDetail
          selected={selected}
          segments={bar.segments}
          costs={costs.categories}
          unassignedRefundCents={costs.unassignedRefundCents}
          fixed={fixed}
          budgetCents={budgetCents}
          leftCents={budgetCents - 1_570_000}
          month="2026-12"
          categoriesById={categoriesById}
        />
      )}
    </MemoryRouter>
  )
}

describe('StackedBudgetBar', () => {
  it('lists every segment with its amount, and the unassigned refunds', () => {
    render(<Budget />)
    const keys = screen.getAllByRole('button').map((b) => clean(b.textContent))
    expect(keys).toEqual([
      '📦 Casa$12,000.00',
      '📦 Comida$4,200.00',
      'Queda$16,300.00',
      'Reembolsos sin asignar−$500.00',
    ])
  })

  it('sizes segments against what you can spend, in the category color', () => {
    const { container } = render(<Budget />)
    const segments = container.querySelectorAll<HTMLElement>('.stacked__track .stacked__segment')
    expect(segments[0].style.width).toBe('37.5%')
    expect(segments[0].style.getPropertyValue('--segment-color')).toBe('#9333ea')
    expect(container.querySelector('.stacked__over')).toBeNull()
  })

  it('shows the detail of a tapped category: spent − refunded = cost', async () => {
    const user = userEvent.setup()
    render(<Budget />)
    await user.click(screen.getByRole('button', { name: /Comida/ }))
    expect(screen.getByRole('button', { name: /Comida/ })).toHaveAttribute('aria-pressed', 'true')
    const detail = screen.getByRole('status')
    expect(clean(detail.textContent)).toContain(
      'Gastaste $4,950.00 − te reembolsaron $750.00 = te costó $4,200.00',
    )
    expect(clean(detail.textContent)).toContain('13 % de lo que puedes gastar')
    expect(screen.getByRole('link', { name: 'Ver movimientos ›' })).toHaveAttribute(
      'href',
      '/movimientos?mes=2026-12&categoria=cat-food',
    )

    // Tapping again closes it.
    await user.click(screen.getByRole('button', { name: /Comida/ }))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('makes it clear when the budget is passed', () => {
    const { container } = render(<Budget budgetCents={1_000_000} />)
    expect(container.querySelector('.stacked__over')).not.toBeNull()
    expect(container.querySelector('.stacked__limit')).not.toBeNull()
    expect(clean(container.querySelector('.stacked__scale')?.textContent)).toBe(
      '$0Puedes gastar $10,000.00 · te pasas $5,700.00',
    )
    expect(screen.queryByRole('button', { name: /Queda/ })).not.toBeInTheDocument()
  })

  it('the compact version is a picture with a summary and no buttons', () => {
    render(
      <StackedBudgetBar
        bar={stackedBar(costs, 3_200_000, 0)}
        categoriesById={categoriesById}
        compact
        label="Te costó $15,700.00 de $32,000.00"
      />,
    )
    expect(screen.getByRole('img', { name: 'Te costó $15,700.00 de $32,000.00' })).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
