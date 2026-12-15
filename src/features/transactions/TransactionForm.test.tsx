import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Account, Category, Transaction } from '../../lib/types'
import { TransactionForm, type TransactionFormProps } from './TransactionForm'

// Fake test data only.
const base = { user_id: 'u1', created_at: '', updated_at: '' }

const account = (id: string, name: string, extra: Partial<Account> = {}): Account => ({
  ...base,
  id,
  name,
  type: 'debit',
  initial_balance_cents: 0,
  last_four: [],
  statement_day: null,
  archived: false,
  ...extra,
})

const category = (id: string, name: string, kind: Category['kind']): Category => ({
  ...base,
  id,
  name,
  kind,
  icon: '🍽️',
  color: '#ea580c',
  sort_order: 0,
  archived: false,
  is_refund: false,
  is_fixed: false,
})

const accounts = [
  account('acc-cash', 'Cartera', { type: 'cash' }),
  account('acc-debit', 'Débito'),
  account('acc-credit', 'Crédito', { type: 'credit', statement_day: 4 }),
  account('acc-old', 'Vieja', { archived: true }),
]
const categories = [
  category('cat-food', 'Comida', 'expense'),
  category('cat-gym', 'Gimnasio', 'expense'),
  category('cat-salary', 'Sueldo', 'income'),
  { ...category('cat-refund', 'Reembolso', 'income'), is_refund: true },
]

function setup(props: Partial<TransactionFormProps> = {}) {
  const onSubmit = vi.fn()
  render(
    <TransactionForm
      accounts={accounts}
      categories={categories}
      defaultAccountId="acc-debit"
      today="2026-12-12"
      onSubmit={onSubmit}
      {...props}
    />,
  )
  return { onSubmit, user: userEvent.setup() }
}

describe('TransactionForm', () => {
  it('saves an expense with today and the last used account by default', async () => {
    const { onSubmit, user } = setup()

    await user.type(screen.getByRole('textbox', { name: 'Monto' }), '1,234.50')
    await user.click(screen.getByRole('radio', { name: 'Comida' }))
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(onSubmit).toHaveBeenCalledWith({
      type: 'expense',
      amount_cents: 123450,
      occurred_on: '2026-12-12',
      account_id: 'acc-debit',
      to_account_id: null,
      category_id: 'cat-food',
      description: null,
      note: null,
      budget_month: null,
      refund_splits: [],
    })
  })

  it('falls back to the first active account if the last one is archived', async () => {
    const { onSubmit, user } = setup({ defaultAccountId: 'acc-old' })

    await user.type(screen.getByRole('textbox', { name: 'Monto' }), '10')
    await user.click(screen.getByRole('radio', { name: 'Comida' }))
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ account_id: 'acc-cash' }))
    expect(screen.queryByRole('option', { name: 'Vieja' })).not.toBeInTheDocument()
  })

  it('shows only categories of the selected type', async () => {
    const { user } = setup()
    expect(screen.queryByRole('radio', { name: 'Sueldo' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: 'Ingreso' }))
    expect(screen.getByRole('radio', { name: 'Sueldo' })).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'Comida' })).not.toBeInTheDocument()
  })

  it('saves a transfer without category', async () => {
    const { onSubmit, user } = setup()

    await user.click(screen.getByRole('radio', { name: 'Transferencia' }))
    await user.type(screen.getByRole('textbox', { name: 'Monto' }), '5000')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Hacia' }), 'acc-credit')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'transfer',
        amount_cents: 500000,
        account_id: 'acc-debit',
        to_account_id: 'acc-credit',
        category_id: null,
      }),
    )
    // The source account is not offered as destination.
    const toOptions = screen.getByRole('combobox', { name: 'Hacia' }).textContent
    expect(toOptions).not.toContain('Débito')
  })

  it('validates amount, category and destination', async () => {
    const { onSubmit, user } = setup()

    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe un monto mayor a cero.')

    await user.type(screen.getByRole('textbox', { name: 'Monto' }), '0')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe un monto mayor a cero.')

    await user.clear(screen.getByRole('textbox', { name: 'Monto' }))
    await user.type(screen.getByRole('textbox', { name: 'Monto' }), '10')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Elige una categoría.')

    await user.click(screen.getByRole('radio', { name: 'Transferencia' }))
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Elige la cuenta destino.')

    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('edits an existing transaction and allows deleting it', async () => {
    const existing: Transaction = {
      ...base,
      id: 'tx-1',
      type: 'expense',
      amount_cents: 2550,
      occurred_on: '2026-12-01',
      account_id: 'acc-credit',
      to_account_id: null,
      category_id: 'cat-food',
      description: 'Tienda de prueba',
      note: null,
      status: 'confirmed',
      source: 'manual',
      email_message_id: null,
      merchant: null,
      possible_duplicate_of: null,
      budget_month: null,
      refund_splits: [],
      concept: null,
    }
    const onDelete = vi.fn()
    const { onSubmit, user } = setup({ initial: existing, onDelete })

    expect(screen.getByRole('textbox', { name: 'Monto' })).toHaveValue('25.50')
    expect(screen.getByLabelText('Fecha')).toHaveValue('2026-12-01')

    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        amount_cents: 2550,
        account_id: 'acc-credit',
        occurred_on: '2026-12-01',
        description: 'Tienda de prueba',
      }),
    )

    await user.click(screen.getByRole('button', { name: 'Borrar movimiento' }))
    expect(onDelete).toHaveBeenCalled()
  })

  it('shows the most used categories first and the rest behind "Ver todas"', async () => {
    const many = Array.from({ length: 9 }, (_, i) => category(`cat-${i}`, `Categoría ${i}`, 'expense'))
    const { user } = setup({ categories: many, recentCategoryIds: ['cat-8', 'cat-8', 'cat-5'] })

    const group = screen.getByRole('radiogroup', { name: 'Categoría' })
    const names = within(group).getAllByRole('radio').map((r) => r.textContent)
    expect(names).toEqual(['Categoría 8', 'Categoría 5', 'Categoría 0', 'Categoría 1', 'Categoría 2', 'Categoría 3', 'Categoría 4'])

    await user.click(screen.getByRole('button', { name: 'Ver todas' }))
    expect(within(group).getAllByRole('radio')).toHaveLength(9)
    await user.click(screen.getByRole('radio', { name: 'Categoría 7' }))
    await user.click(screen.getByRole('button', { name: 'Ver menos' }))

    // The chosen category stays visible.
    expect(screen.getByRole('radio', { name: 'Categoría 7' })).toHaveAttribute('aria-checked', 'true')
    expect(within(group).getAllByRole('radio')).toHaveLength(8)
  })

  it('has no "Ver todas" when every category fits', () => {
    setup()
    expect(screen.queryByRole('button', { name: 'Ver todas' })).not.toBeInTheDocument()
  })

  it('chooses the type with the arrow keys', async () => {
    const { user } = setup()
    screen.getByRole('radio', { name: 'Gasto' }).focus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('radio', { name: 'Ingreso' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: 'Ingreso' })).toHaveFocus()
  })

  it('asks to create an account first when there are none', () => {
    setup({ accounts: [] })
    expect(screen.getByText(/Primero crea una cuenta/)).toBeInTheDocument()
  })

  describe('budget month and refunds', () => {
    it('an income in the last 5 days counts for next month by default', async () => {
      const { onSubmit, user } = setup({ today: '2026-12-29' })
      await user.click(screen.getByRole('radio', { name: 'Ingreso' }))
      await user.type(screen.getByRole('textbox', { name: 'Monto' }), '100')
      await user.click(screen.getByRole('radio', { name: 'Sueldo' }))

      const group = screen.getByRole('group', { name: 'Cuenta para' })
      expect(within(group).getByRole('button', { name: 'enero' })).toHaveAttribute('aria-pressed', 'true')
      await user.click(screen.getByRole('button', { name: 'Guardar' }))

      // Automatic: stored as null so it follows the date.
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ budget_month: null }))
    })

    it('can be corrected to the month of the date', async () => {
      const { onSubmit, user } = setup({ today: '2026-12-29' })
      await user.click(screen.getByRole('radio', { name: 'Ingreso' }))
      await user.type(screen.getByRole('textbox', { name: 'Monto' }), '100')
      await user.click(screen.getByRole('radio', { name: 'Sueldo' }))
      await user.click(screen.getByRole('button', { name: 'diciembre' }))
      await user.click(screen.getByRole('button', { name: 'Guardar' }))

      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ budget_month: '2026-12-01' }))
    })

    it('a refund counts on its date and offers the previous month', async () => {
      const { onSubmit, user } = setup({ today: '2026-12-29' })
      await user.click(screen.getByRole('radio', { name: 'Ingreso' }))
      await user.type(screen.getByRole('textbox', { name: 'Monto' }), '100')
      await user.click(screen.getByRole('radio', { name: 'Reembolso' }))

      const group = screen.getByRole('group', { name: 'Cuenta para' })
      expect(within(group).getByRole('button', { name: 'diciembre' })).toHaveAttribute('aria-pressed', 'true')
      expect(within(group).getByRole('button', { name: 'noviembre' })).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Guardar' }))

      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ budget_month: null, refund_splits: [] }),
      )
    })

    it('a refund can be split across expense categories, with the rest unassigned', async () => {
      const { onSubmit, user } = setup()
      await user.click(screen.getByRole('radio', { name: 'Ingreso' }))
      await user.type(screen.getByRole('textbox', { name: 'Monto' }), '1,500')
      await user.click(screen.getByRole('radio', { name: 'Reembolso' }))

      // The first part proposes the whole refund.
      await user.click(screen.getByRole('button', { name: '+ Agregar categoría' }))
      await user.selectOptions(screen.getByRole('combobox', { name: 'Categoría de la parte 1' }), 'cat-gym')
      const first = screen.getByRole('textbox', { name: 'Monto de la parte 1' })
      expect(first).toHaveValue('1500.00')
      await user.clear(first)
      await user.type(first, '748')
      expect(screen.getByText(/Sin asignar: \$752\.00/)).toBeInTheDocument()

      // The second part proposes what is left.
      await user.click(screen.getByRole('button', { name: '+ Agregar categoría' }))
      expect(screen.getByRole('textbox', { name: 'Monto de la parte 2' })).toHaveValue('752.00')
      await user.selectOptions(screen.getByRole('combobox', { name: 'Categoría de la parte 2' }), 'cat-food')
      await user.clear(screen.getByRole('textbox', { name: 'Monto de la parte 2' }))
      await user.type(screen.getByRole('textbox', { name: 'Monto de la parte 2' }), '700')
      expect(screen.getByText(/Sin asignar: \$52\.00/)).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Guardar' }))

      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          amount_cents: 150000,
          refund_splits: [
            { category_id: 'cat-gym', amount_cents: 74800 },
            { category_id: 'cat-food', amount_cents: 70000 },
          ],
        }),
      )
    })

    it('does not save a split larger than the refund', async () => {
      const { onSubmit, user } = setup()
      await user.click(screen.getByRole('radio', { name: 'Ingreso' }))
      await user.type(screen.getByRole('textbox', { name: 'Monto' }), '100')
      await user.click(screen.getByRole('radio', { name: 'Reembolso' }))
      await user.click(screen.getByRole('button', { name: '+ Agregar categoría' }))
      await user.selectOptions(screen.getByRole('combobox', { name: 'Categoría de la parte 1' }), 'cat-gym')
      await user.clear(screen.getByRole('textbox', { name: 'Monto de la parte 1' }))
      await user.type(screen.getByRole('textbox', { name: 'Monto de la parte 1' }), '150')

      expect(screen.getByText(/Repartiste \$50\.00 de más/)).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Guardar' }))
      expect(onSubmit).not.toHaveBeenCalled()
      expect(screen.getByRole('alert')).toHaveTextContent('Repartiste $50.00 más que el reembolso.')
    })

    it('a category already used is not offered again', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('radio', { name: 'Ingreso' }))
      await user.type(screen.getByRole('textbox', { name: 'Monto' }), '100')
      await user.click(screen.getByRole('radio', { name: 'Reembolso' }))
      await user.click(screen.getByRole('button', { name: '+ Agregar categoría' }))
      await user.selectOptions(screen.getByRole('combobox', { name: 'Categoría de la parte 1' }), 'cat-gym')
      await user.click(screen.getByRole('button', { name: '+ Agregar categoría' }))
      const second = screen.getByRole('combobox', { name: 'Categoría de la parte 2' })
      expect(within(second).queryByRole('option', { name: /Gimnasio/ })).not.toBeInTheDocument()
    })

    it('expenses have neither field', async () => {
      const { onSubmit, user } = setup()
      await user.type(screen.getByRole('textbox', { name: 'Monto' }), '100')
      await user.click(screen.getByRole('radio', { name: 'Comida' }))
      expect(screen.queryByRole('group', { name: 'Cuenta para' })).not.toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Guardar' }))

      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ budget_month: null, refund_splits: [] }),
      )
    })
  })
})
