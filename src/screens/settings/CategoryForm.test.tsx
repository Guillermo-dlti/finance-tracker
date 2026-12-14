import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CATEGORY_PALETTE } from '../../lib/palette'
import type { Category } from '../../lib/types'
import { CategoryForm } from './CategoriesScreen'

const mutate = vi.fn()
vi.mock('../../data/categories', () => ({
  useCategories: () => ({ data: [] }),
  useSaveCategory: () => ({ mutate, isPending: false, error: null }),
  useSetCategoryArchived: () => ({ mutate: vi.fn(), isPending: false, error: null }),
}))

// Fake test data only.
const category = (id: string, name: string, color: string, extra: Partial<Category> = {}): Category =>
  ({ id, name, icon: '📦', color, kind: 'expense', archived: false, is_refund: false, is_fixed: false, ...extra }) as Category

const all = [
  category('a', 'Comida', '#257de0'),
  category('b', 'Súper', '#ed990e'),
  category('c', 'Sueldo', '#843f0f', { kind: 'income' }),
]

describe('CategoryForm colors', () => {
  it('a new expense category starts on the first free color and cannot take a used one', () => {
    render(<CategoryForm allCategories={all} kind="expense" nextSortOrder={10} onDone={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Color azul, usado por Comida' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Color naranja, usado por Súper' })).toBeDisabled()
    // The income's color is free for expenses.
    expect(screen.getByRole('button', { name: 'Color café' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('editing keeps its own color available', () => {
    render(
      <CategoryForm category={all[0]} allCategories={all} kind="expense" nextSortOrder={10} onDone={vi.fn()} />,
    )
    expect(screen.getByRole('button', { name: 'Color azul' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Color azul' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('income categories can share colors', () => {
    render(<CategoryForm allCategories={all} kind="income" nextSortOrder={10} onDone={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Color azul' })).toBeEnabled()
  })

  it('says when all 16 colors are taken', async () => {
    const full = CATEGORY_PALETTE.map((c, i) => category(`x${i}`, `Cat ${i}`, c))
    render(<CategoryForm allCategories={full} kind="expense" nextSortOrder={10} onDone={vi.fn()} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Ya usaste los 16 colores')
    await userEvent.setup().type(screen.getByRole('textbox', { name: 'Nombre' }), 'Nueva')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Guardar' }))
    expect(mutate).not.toHaveBeenCalled()
  })
})
