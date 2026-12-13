import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Category } from '../../lib/types'
import { CategoryBars } from './CategoryBars'

const category = (id: string, name: string): Category =>
  ({ id, name, icon: '📦', color: '#16a34a', kind: 'expense', archived: false }) as Category

const categoriesById = new Map([
  ['cat-a', category('cat-a', 'Comida')],
  ['cat-b', category('cat-b', 'Transporte')],
])

describe('CategoryBars', () => {
  it('lists categories in the given order with amount and share', () => {
    render(
      <CategoryBars
        data={[
          { categoryId: 'cat-b', cents: 7_500 },
          { categoryId: 'cat-a', cents: 2_500 },
        ]}
        categoriesById={categoriesById}
      />,
    )
    const rows = screen.getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('Transporte')
    expect(rows[0]).toHaveTextContent('75 %')
    expect(rows[1]).toHaveTextContent('Comida')
    expect(rows[1]).toHaveTextContent('25 %')
  })

  it('says when there is nothing to show', () => {
    render(<CategoryBars data={[]} categoriesById={categoriesById} />)
    expect(screen.getByText('No hay gastos en este mes.')).toBeInTheDocument()
  })
})
