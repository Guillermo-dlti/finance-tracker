import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { CategoryCosts } from '../../lib/budget'
import type { Category } from '../../lib/types'
import { CategoryBars } from './CategoryBars'

const category = (id: string, name: string): Category =>
  ({ id, name, icon: '📦', color: '#16a34a', kind: 'expense', archived: false }) as Category

const categoriesById = new Map([
  ['cat-a', category('cat-a', 'Comida')],
  ['cat-b', category('cat-b', 'Transporte')],
  ['cat-c', category('cat-c', 'Gimnasio')],
])

// Intl may use a narrow no-break space; compare without it.
const text = (el: HTMLElement) => el.textContent?.replace(/\s/g, ' ')

const costs: CategoryCosts = {
  categories: [
    { categoryId: 'cat-b', spentCents: 7_500, refundedCents: 0, costCents: 7_500 },
    { categoryId: 'cat-a', spentCents: 4_950, refundedCents: 750, costCents: 4_200 },
    { categoryId: 'cat-c', spentCents: 1_000, refundedCents: 1_000, costCents: 0 },
  ],
  unassignedRefundCents: 300,
}

describe('CategoryBars', () => {
  it('"Te costó" shows spent − refunded = cost, largest cost first', () => {
    render(<CategoryBars mode="cost" costs={costs} categoriesById={categoriesById} />)
    const rows = screen.getAllByRole('listitem')
    expect(rows.map((r) => r.textContent?.split('$')[0].trim())).toEqual([
      '📦 Transporte',
      '📦 Comida',
      '📦 Gimnasio',
    ])
    expect(text(rows[0])).toContain('$75.00 · 64 %')
    expect(text(rows[1])).toContain('$49.50 − $7.50 = $42.00 · 36 %')
    // Fully refunded: still listed, so the refund is visible.
    expect(text(rows[2])).toContain('$10.00 − $10.00 = $0.00')
  })

  it('"Te costó" draws the refunded part lighter after what you paid', () => {
    const { container } = render(
      <CategoryBars mode="cost" costs={costs} categoriesById={categoriesById} />,
    )
    const comida = container.querySelectorAll('.category-bars__track')[1]
    const paid = comida.querySelector<HTMLElement>('.category-bars__paid')!
    const refunded = comida.querySelector<HTMLElement>('.category-bars__refunded')!
    expect(parseFloat(paid.style.width)).toBeCloseTo((4_200 / 7_500) * 100)
    expect(parseFloat(refunded.style.width)).toBeCloseTo((750 / 7_500) * 100)
  })

  it('"Gastaste" lists gross spending', () => {
    render(<CategoryBars mode="spent" costs={costs} categoriesById={categoriesById} />)
    const rows = screen.getAllByRole('listitem')
    expect(text(rows[1])).toContain('Comida')
    expect(text(rows[1])).toContain('$49.50')
    expect(text(rows[1])).not.toContain('−')
  })

  it('"Reembolsos" lists refunds per category and the unassigned part', () => {
    render(<CategoryBars mode="refunds" costs={costs} categoriesById={categoriesById} />)
    const rows = screen.getAllByRole('listitem')
    expect(rows.map((r) => r.textContent?.split('$')[0].replace(/\s/g, ' ').trim())).toEqual([
      '📦 Gimnasio',
      '📦 Comida',
      '↩️ Sin asignar',
    ])
    expect(text(rows[2])).toContain('$3.00')
  })

  it('says when there is nothing to show', () => {
    const empty = { categories: [], unassignedRefundCents: 0 }
    const { rerender } = render(
      <CategoryBars mode="cost" costs={empty} categoriesById={categoriesById} />,
    )
    expect(screen.getByText('No hay gastos en este mes.')).toBeInTheDocument()
    rerender(<CategoryBars mode="refunds" costs={empty} categoriesById={categoriesById} />)
    expect(screen.getByText('No hay reembolsos en este mes.')).toBeInTheDocument()
  })
})
