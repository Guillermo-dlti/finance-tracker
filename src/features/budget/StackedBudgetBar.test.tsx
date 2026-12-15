import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { costMap, stackedBar, type CategoryCosts } from '../../lib/budget'
import type { Category } from '../../lib/types'
import { StackedBudgetBar } from './StackedBudgetBar'

// Fake test data only.
const category = (id: string, name: string): Category =>
  ({ id, name, kind: 'expense', archived: false }) as Category

const categoriesById = new Map([
  ['cat-rent', category('cat-rent', 'Casa')],
  ['cat-food', category('cat-food', 'Comida rápida')],
  ['cat-super', category('cat-super', 'Súper')],
  ['cat-gas', category('cat-gas', 'Gasolina')],
  ['cat-gift', category('cat-gift', 'Regalos')],
])

const cost = (categoryId: string, spentCents: number, refundedCents = 0) => ({
  categoryId,
  spentCents,
  refundedCents,
  costCents: spentCents - refundedCents,
})

const costs: CategoryCosts = {
  categories: [
    cost('cat-rent', 1_200_000),
    cost('cat-food', 495_000, 75_000),
    cost('cat-super', 210_000),
    cost('cat-gas', 100_000),
    cost('cat-gift', 70_000),
  ],
  unassignedRefundCents: 0,
}

const clean = (s: string | null | undefined) => s?.replace(/\s/g, ' ')

function setup(budgetCents: number, pendingCents = 0) {
  const view = render(
    <StackedBudgetBar
      bar={stackedBar(costs, budgetCents, pendingCents)}
      costByCategory={costMap(costs)}
      pendingCents={pendingCents}
      categoriesById={categoriesById}
      label="Resumen de la barra"
    />,
  )
  return { ...view, user: userEvent.setup() }
}

const segments = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('.budget-bar__track > .budget-bar__segment')]

const picked = () => clean(document.querySelector('.budget-bar__picked')?.textContent)

describe('StackedBudgetBar', () => {
  it('shows the top 3 categories, "Otras" and what is left, sized against what you can spend', () => {
    const { container } = setup(3_200_000)
    expect(screen.getByRole('group', { name: 'Resumen de la barra' })).toBeInTheDocument()
    const parts = segments(container)
    expect(parts.map((p) => p.className.split(' ')[1].replace('budget-bar__segment--', ''))).toEqual([
      'category',
      'category',
      'category',
      'others',
      'left',
    ])
    // Casa cost 12,000 of 32,000.
    expect(parts[0].style.flexGrow).toBe('1200000')
    expect(parts[4].style.flexGrow).toBe('1200000')
  })

  it('paints categories in grays from dark to light, with no text inside', () => {
    const { container } = setup(3_200_000)
    const parts = segments(container)
    expect(parts.slice(0, 4).map((p) => p.style.getPropertyValue('--segment'))).toEqual([
      'var(--cat-1)',
      'var(--cat-2)',
      'var(--cat-3)',
      'var(--cat-4)',
    ])
    expect(parts.every((p) => p.textContent === '')).toBe(true)
  })

  it('does not draw refunds', () => {
    const { container } = setup(3_200_000)
    expect(container.textContent).not.toMatch(/reembols/i)
    // Comida takes what it cost (4,200), not what was spent.
    expect(segments(container)[1].style.flexGrow).toBe('420000')
  })

  it('starts with the first part picked and names it below', () => {
    setup(3_200_000)
    expect(screen.getByRole('button', { name: /Casa/ })).toHaveAttribute('aria-pressed', 'true')
    expect(picked()).toBe('Casa · $12,000.00 37 % de $32,000.00')
    expect(screen.getByText('Toca la barra para ver cada categoría')).toBeInTheDocument()
  })

  it('tapping a part highlights it and shows its amount', async () => {
    const { user } = setup(3_200_000)
    await user.click(screen.getByRole('button', { name: /Comida rápida/ }))
    expect(screen.getByRole('button', { name: /Comida rápida/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /Casa/ })).toHaveAttribute('aria-pressed', 'false')
    expect(picked()).toBe('Comida rápida · $4,200.00 13 % de $32,000.00')
    await user.click(screen.getByRole('button', { name: /Otras/ }))
    expect(picked()).toBe('Otras 2 categorías · $1,700.00 5 % de $32,000.00')
  })

  it('fixed still to pay is a part of its own', async () => {
    const { container, user } = setup(3_200_000, 300_000)
    expect(segments(container).map((p) => p.className)).toContain('budget-bar__segment budget-bar__segment--pending')
    await user.click(screen.getByRole('button', { name: /Fijos por pagar/ }))
    expect(picked()).toBe('Fijos por pagar · $3,000.00 9 % de $32,000.00')
  })

  it('stays full and adds a red bar in proportion to how much was passed', () => {
    const { container } = setup(1_500_000)
    expect(segments(container).some((p) => p.className.includes('--left'))).toBe(false)
    expect(container.querySelector('.budget-bar__over--pending')).toBeNull()
    const fill = container.querySelector<HTMLElement>('.budget-bar__over-fill')!
    // Te costó 20,000 against 15,000: a third of the bar.
    expect(parseFloat(fill.style.width)).toBeCloseTo(33.33, 1)
  })

  it('the second bar is not red when only fixed still to pay would pass it', () => {
    const { container } = setup(2_050_000, 100_000)
    expect(container.querySelector('.budget-bar__over--pending')).not.toBeNull()
  })
})
