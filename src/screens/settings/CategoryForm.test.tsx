import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Category } from '../../lib/types'
import { CategoryForm } from './CategoriesScreen'

const mutate = vi.fn()
vi.mock('../../data/categories', () => ({
  useCategories: () => ({ data: [] }),
  useSaveCategory: () => ({ mutate, isPending: false, error: null }),
  useSetCategoryArchived: () => ({ mutate: vi.fn(), isPending: false, error: null }),
}))

// Fake test data only.
const comida = {
  id: 'a',
  name: 'Comida',
  kind: 'expense',
  archived: false,
  is_refund: false,
  is_fixed: false,
  role: null,
} as Category

describe('CategoryForm', () => {
  beforeEach(() => mutate.mockClear())

  it('has no emoji or color pickers', () => {
    render(<CategoryForm kind="expense" nextSortOrder={10} onDone={vi.fn()} />)
    expect(screen.queryByText('Emoji')).not.toBeInTheDocument()
    expect(screen.queryByText('Color')).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Es gasto fijo' })).toBeInTheDocument()
  })

  it('asks for a name', async () => {
    render(<CategoryForm kind="expense" nextSortOrder={10} onDone={vi.fn()} />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe un nombre.')
    expect(mutate).not.toHaveBeenCalled()
  })

  it('saves name, kind and flags without icon or color', async () => {
    const user = userEvent.setup()
    render(<CategoryForm kind="expense" nextSortOrder={30} onDone={vi.fn()} />)
    await user.type(screen.getByRole('textbox', { name: 'Nombre' }), 'Renta')
    await user.click(screen.getByRole('checkbox', { name: 'Es gasto fijo' }))
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(mutate).toHaveBeenCalledWith(
      {
        id: undefined,
        input: { name: 'Renta', kind: 'expense', is_refund: false, is_fixed: true },
        sortOrder: 30,
      },
      expect.anything(),
    )
  })

  it('system categories explain themselves and cannot be fixed or refunds', () => {
    render(
      <CategoryForm
        category={{ ...comida, name: 'Pago de deuda', role: 'debt_settlement' }}
        kind="expense"
        nextSortOrder={10}
        onDone={vi.fn()}
      />,
    )
    expect(screen.getByText(/no cuenta en el presupuesto/)).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Es gasto fijo' })).not.toBeInTheDocument()
  })

  it('income categories offer the refund flag, not the fixed one', () => {
    render(<CategoryForm category={{ ...comida, kind: 'income' }} kind="income" nextSortOrder={10} onDone={vi.fn()} />)
    expect(screen.getByRole('checkbox', { name: 'Es reembolso' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Es gasto fijo' })).not.toBeInTheDocument()
  })
})
