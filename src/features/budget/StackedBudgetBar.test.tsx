import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { stackedBar, type CategoryCosts } from '../../lib/budget'
import type { Category } from '../../lib/types'
import { StackedBudgetBar } from './StackedBudgetBar'

// Fake test data only.
const category = (id: string, name: string, icon: string, color: string): Category =>
  ({ id, name, icon, color, kind: 'expense', archived: false }) as Category

const categoriesById = new Map([
  ['cat-rent', category('cat-rent', 'Casa', '🏠', '#74289f')],
  ['cat-food', category('cat-food', 'Comida rápida', '🍽️', '#ed990e')],
  ['cat-super', category('cat-super', 'Súper', '🛒', '#139948')],
  ['cat-gas', category('cat-gas', 'Gasolina', '⛽', '#45c1d4')],
  ['cat-gift', category('cat-gift', 'Regalos', '🎁', '#ab6595')],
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

function setup(budgetCents: number, pendingCents = 0, compact = false) {
  return render(
    <StackedBudgetBar
      bar={stackedBar(costs, budgetCents, pendingCents)}
      categoriesById={categoriesById}
      compact={compact}
      label="Resumen de la barra"
    />,
  )
}

const segments = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('.budget-bar__track > .budget-bar__segment')]

describe('StackedBudgetBar', () => {
  it('shows the top 3 categories, "Otras" and what is left, sized against what you can spend', () => {
    const { container } = setup(3_200_000)
    expect(screen.getByRole('img', { name: 'Resumen de la barra' })).toBeInTheDocument()
    const parts = segments(container)
    expect(parts.map((p) => p.className.replace('budget-bar__segment budget-bar__segment--', ''))).toEqual([
      'category',
      'category',
      'category',
      'others',
      'left',
    ])
    expect(parts[0].style.width).toBe('37.5%')
    expect(parts[0].style.background).toBe('rgb(116, 40, 159)')
    // White text on the dark purple, dark text on the light orange.
    expect(parts[0].style.color).toBe('rgb(255, 255, 255)')
    expect(parts[1].style.color).toBe('rgb(17, 24, 39)')
  })

  it('labels each segment with its emoji and the first word of its name', () => {
    const { container } = setup(3_200_000)
    const parts = segments(container)
    expect(clean(parts[0].textContent)).toBe('🏠Casa')
    expect(clean(parts[1].textContent)).toBe('🍽️Comida')
    expect(clean(parts[3].textContent)).toBe('Otras')
    expect(clean(parts[4].textContent)).toBe('Te quedan $12,000.00')
  })

  it('does not draw refunds', () => {
    const { container } = setup(3_200_000)
    expect(container.textContent).not.toMatch(/reembols/i)
    // Comida takes what it cost (4,200), not what was spent.
    expect(segments(container)[1].style.width).toBe('13.125%')
  })

  it('stays full and adds a red bar with how much was passed', () => {
    const { container } = setup(1_500_000)
    expect(segments(container).some((p) => p.className.includes('--left'))).toBe(false)
    const fill = container.querySelector<HTMLElement>('.budget-bar__over-fill')!
    // Te costó 20,000 against 15,000: a third of the bar.
    expect(parseFloat(fill.style.width)).toBeCloseTo(33.33, 1)
    expect(clean(screen.getByText(/Te pasaste por/).textContent)).toBe('Te pasaste por $5,000.00')
  })

  it('says when only fixed still to pay would pass it', () => {
    setup(2_050_000, 100_000)
    expect(clean(screen.getByText(/te pasarías/).textContent)).toBe(
      'Con los fijos por pagar te pasarías por $500.00',
    )
  })

  it('compact shows only emojis', () => {
    const { container } = setup(3_200_000, 0, true)
    expect(container.querySelector('.budget-bar__name')).toBeNull()
    expect(container.textContent).not.toContain('Te quedan')
    expect(clean(segments(container)[0].textContent)).toBe('🏠')
  })
})
