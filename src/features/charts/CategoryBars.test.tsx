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

const names = (rows: HTMLElement[]) =>
  rows.map((r) => r.querySelector('.category-bars__label span')?.textContent)

describe('CategoryBars', () => {
  it('"Te costó" lists the cost by category, largest first, with names only', () => {
    render(<CategoryBars mode="cost" costs={costs} categoriesById={categoriesById} />)
    const rows = screen.getAllByRole('listitem')
    expect(names(rows)).toEqual(['Transporte', 'Comida', 'Gimnasio'])
    expect(text(rows[0])).toContain('$75.00')
    expect(text(rows[1])).toContain('$42.00')
    // No emojis or color swatches from the category.
    expect(rows.map((r) => r.textContent).join('')).not.toMatch(/\p{Extended_Pictographic}/u)
    expect(rows.some((r) => r.querySelector('[style*="--bar-color"]'))).toBe(false)
  })

  it('"Te costó" notes what was spent and refunded when there was a refund', () => {
    render(<CategoryBars mode="cost" costs={costs} categoriesById={categoriesById} />)
    const rows = screen.getAllByRole('listitem')
    expect(text(rows[0])).not.toContain('Gastaste')
    expect(text(rows[1])).toContain('Gastaste $49.50 · te reembolsaron $7.50')
    // Fully refunded: still listed, so the refund is visible.
    expect(text(rows[2])).toContain('$0.00')
    expect(text(rows[2])).toContain('Gastaste $10.00 · te reembolsaron $10.00')
  })

  it('"Te costó" draws the refunded part lighter after what you paid, on one scale', () => {
    const { container } = render(
      <CategoryBars mode="cost" costs={costs} categoriesById={categoriesById} />,
    )
    const comida = container.querySelectorAll('.category-bars__track')[1]
    const paid = comida.querySelector<HTMLElement>('.category-bars__solid')!
    const refunded = comida.querySelector<HTMLElement>('.category-bars__refunded')!
    expect(parseFloat(paid.style.width)).toBeCloseTo((4_200 / 7_500) * 100)
    expect(parseFloat(refunded.style.width)).toBeCloseTo((750 / 7_500) * 100)
  })

  it('"Gastaste" lists gross spending', () => {
    render(<CategoryBars mode="spent" costs={costs} categoriesById={categoriesById} />)
    const rows = screen.getAllByRole('listitem')
    expect(names(rows)).toEqual(['Transporte', 'Comida', 'Gimnasio'])
    expect(text(rows[1])).toContain('$49.50')
    expect(text(rows[1])).not.toContain('reembolsaron')
  })

  it('"Reembolsos" lists refunds per category and the unassigned part', () => {
    const { container } = render(
      <CategoryBars mode="refunds" costs={costs} categoriesById={categoriesById} />,
    )
    const rows = screen.getAllByRole('listitem')
    expect(names(rows)).toEqual(['Gimnasio', 'Comida', 'Sin asignar'])
    expect(text(rows[2])).toContain('−$3.00')
    // Refunds are drawn in the refunded tone only.
    expect(container.querySelector('.category-bars__solid')).toBeNull()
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
