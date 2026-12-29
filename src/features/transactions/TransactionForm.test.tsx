import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { pickCategory } from '../../test/pickCategory'
import { typeAmount } from '../../test/typeAmount'
import { holdFor, fakeHoldTimers } from '../../test/hold'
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
  role: null,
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

    await typeAmount(user, '1234.50')
    await pickCategory(user, 'Comida')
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
    }, {})
  })

  it('falls back to the first active account if the last one is archived', async () => {
    const { onSubmit, user } = setup({ defaultAccountId: 'acc-old' })

    await typeAmount(user, '10')
    await pickCategory(user, 'Comida')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ account_id: 'acc-cash' }), {})
    expect(screen.queryByRole('option', { name: 'Vieja' })).not.toBeInTheDocument()
  })

  it('shows only categories of the selected type', async () => {
    const { user } = setup()
    const options = async () => {
      await user.click(screen.getByRole('button', { name: /^Categoría/ }))
      const names = within(screen.getByRole('dialog', { name: 'Categoría' }))
        .getAllByRole('option')
        .map((o) => o.textContent)
      await user.click(screen.getByRole('button', { name: 'Cancelar' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      return names
    }
    expect(await options()).toEqual(['Comida', 'Gimnasio'])

    await user.click(screen.getByRole('radio', { name: 'Ingreso' }))
    expect(await options()).toEqual(['Reembolso', 'Sueldo'])
  })

  it('types the amount on the number pad, with thousands commas and the cents in gray', async () => {
    const { user } = setup()
    const amount = screen.getByRole('status', { name: 'Monto' })
    expect(amount).toHaveTextContent('$0.00')

    await typeAmount(user, '12345.6')
    expect(amount).toHaveTextContent('$12,345.60')

    // A third decimal is refused: the amount stays as it was.
    await typeAmount(user, '78')
    expect(amount).toHaveTextContent('$12,345.67')
    await typeAmount(user, '9')
    expect(amount).toHaveTextContent('$12,345.67')

    await user.click(screen.getByRole('button', { name: 'Borrar' }))
    expect(amount).toHaveTextContent('$12,345.60')
  })

  it('takes the amount from a physical keyboard too, but not while writing a note', async () => {
    const { onSubmit, user } = setup()
    await user.keyboard('42,5')
    expect(screen.getByRole('status', { name: 'Monto' })).toHaveTextContent('$42.50')

    await user.click(screen.getByRole('textbox', { name: 'Nota' }))
    expect(screen.queryByRole('group', { name: 'Teclado numérico' })).not.toBeInTheDocument()
    await user.keyboard('7')
    expect(screen.getByRole('textbox', { name: 'Nota' })).toHaveValue('7')
    expect(screen.getByRole('status', { name: 'Monto' })).toHaveTextContent('$42.50')

    await pickCategory(user, 'Comida')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    // The pad stays folded; a key typed on the keyboard brings it back.
    expect(screen.queryByRole('group', { name: 'Teclado numérico' })).not.toBeInTheDocument()
    await user.keyboard('{Backspace}')
    expect(screen.getByRole('group', { name: 'Teclado numérico' })).toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Monto' })).toHaveTextContent('$42.00')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ amount_cents: 4200, note: '7' }), {})
  })

  describe('number pad', () => {
    const pad = () => screen.queryByRole('group', { name: 'Teclado numérico' })
    const editAmount = () => screen.getByRole('button', { name: 'Editar monto' })

    it('is out for a new movement and folds away when another row is touched', async () => {
      const { user } = setup()
      expect(pad()).toBeInTheDocument()
      expect(editAmount()).toHaveAttribute('aria-expanded', 'true')

      await pickCategory(user, 'Comida')
      expect(pad()).not.toBeInTheDocument()
      expect(editAmount()).toHaveAttribute('aria-expanded', 'false')

      // Touching the big amount brings it back.
      await user.click(editAmount())
      expect(pad()).toBeInTheDocument()

      // Any row: the account, the date, a text field, "¿Alguien te debe parte?".
      await user.click(screen.getByRole('combobox', { name: 'Cuenta' }))
      expect(pad()).not.toBeInTheDocument()
      await user.click(editAmount())
      await user.click(screen.getByRole('textbox', { name: 'Descripción' }))
      expect(pad()).not.toBeInTheDocument()
      expect(screen.getByRole('textbox', { name: 'Descripción' })).toHaveFocus()

      // Back to the amount: the text field lets go of the system keyboard.
      await user.click(editAmount())
      expect(pad()).toBeInTheDocument()
      expect(screen.getByRole('textbox', { name: 'Descripción' })).not.toHaveFocus()
    })

    it('keeps "Guardar" in reach while folded, and the type choice leaves it as it is', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('radio', { name: 'Ingreso' }))
      expect(pad()).toBeInTheDocument()
      await user.click(screen.getByLabelText('Fecha'))
      expect(pad()).not.toBeInTheDocument()
      await user.click(screen.getByRole('radio', { name: 'Transferencia' }))
      expect(pad()).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Guardar' })).toBeEnabled()
    })

    it('comes back when saving without an amount', async () => {
      const { onSubmit, user } = setup()
      await pickCategory(user, 'Comida')
      expect(pad()).not.toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Guardar' }))
      expect(screen.getByRole('alert')).toHaveTextContent('Escribe un monto mayor a cero.')
      expect(pad()).toBeInTheDocument()
      expect(onSubmit).not.toHaveBeenCalled()
    })

    it('starts folded when editing a movement', async () => {
      const { user } = setup({
        initial: {
          ...base,
          id: 'tx-1',
          type: 'expense',
          amount_cents: 2550,
          occurred_on: '2026-12-01',
          account_id: 'acc-credit',
          to_account_id: null,
          category_id: 'cat-food',
          description: null,
          note: null,
          status: 'confirmed',
          source: 'manual',
          email_message_id: null,
          sources: [],
          merchant: null,
          possible_duplicate_of: null,
          budget_month: null,
          refund_splits: [],
          concept: null,
        },
      })
      expect(pad()).not.toBeInTheDocument()
      expect(editAmount()).toHaveAttribute('aria-expanded', 'false')
      await user.click(editAmount())
      await user.click(screen.getByRole('button', { name: 'Borrar' }))
      await typeAmount(user, '9')
      expect(screen.getByRole('status', { name: 'Monto' })).toHaveTextContent('$25.59')
    })
  })

  it('saves a transfer without category', async () => {
    const { onSubmit, user } = setup()

    await user.click(screen.getByRole('radio', { name: 'Transferencia' }))
    await typeAmount(user, '5000')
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
      {},
    )
    // The source account is not offered as destination.
    const toOptions = screen.getByRole('combobox', { name: 'Hacia' }).textContent
    expect(toOptions).not.toContain('Débito')
  })

  it('validates amount, category and destination', async () => {
    const { onSubmit, user } = setup()

    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe un monto mayor a cero.')

    await typeAmount(user, '0')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe un monto mayor a cero.')

    await user.click(screen.getByRole('button', { name: 'Borrar' }))
    await typeAmount(user, '10')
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
      sources: [],
      merchant: null,
      possible_duplicate_of: null,
      budget_month: null,
      refund_splits: [],
      concept: null,
    }
    const onDelete = vi.fn()
    const { onSubmit, user } = setup({ initial: existing, onDelete })

    expect(screen.getByRole('status', { name: 'Monto' })).toHaveTextContent('$25.50')
    expect(screen.getByLabelText('Fecha')).toHaveValue('2026-12-01')

    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        amount_cents: 2550,
        account_id: 'acc-credit',
        occurred_on: '2026-12-01',
        description: 'Tienda de prueba',
      }),
      {},
    )

    // Deleting asks to hold the button: a tap is not enough.
    const remove = screen.getByRole('button', { name: 'Borrar movimiento' })
    await user.click(remove)
    expect(onDelete).not.toHaveBeenCalled()
    fakeHoldTimers()
    holdFor(remove, 700)
    vi.useRealTimers()
    expect(onDelete).toHaveBeenCalledTimes(1)
  })

  it('picks the category in a sheet: recent ones on top, then all by name', async () => {
    const many = ['Ropa', 'Agua', 'Luz', 'Cine', 'Gas', 'Taxi', 'Bar'].map((name, i) =>
      category(`cat-${i}`, name, 'expense'),
    )
    const { onSubmit, user } = setup({
      categories: many,
      recentCategoryIds: ['cat-5', 'cat-5', null, 'cat-2'],
    })

    expect(screen.getByRole('button', { name: 'Categoría: sin elegir' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Categoría/ }))
    const names = (list: string) =>
      within(screen.getByRole('listbox', { name: list }))
        .getAllByRole('option')
        .map((o) => o.textContent)
    expect(names('Recientes')).toEqual(['Taxi', 'Luz'])
    expect(names('Todas')).toEqual(['Agua', 'Bar', 'Cine', 'Gas', 'Luz', 'Ropa', 'Taxi'])

    await user.click(within(screen.getByRole('listbox', { name: 'Todas' })).getByRole('option', { name: 'Cine' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Categoría: Cine' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Categoría/ }))
    expect(screen.getAllByRole('option', { name: 'Cine' })[0]).toHaveAttribute('aria-selected', 'true')
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))

    await typeAmount(user, '10')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ category_id: 'cat-3' }), {})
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
      await typeAmount(user, '100')
      await pickCategory(user, 'Sueldo')

      const group = screen.getByRole('radiogroup', { name: 'Cuenta para' })
      expect(within(group).getByRole('radio', { name: 'enero' })).toHaveAttribute('aria-checked', 'true')
      await user.click(screen.getByRole('button', { name: 'Guardar' }))

      // Automatic: stored as null so it follows the date.
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ budget_month: null }), {})
    })

    it('can be corrected to the month of the date', async () => {
      const { onSubmit, user } = setup({ today: '2026-12-29' })
      await user.click(screen.getByRole('radio', { name: 'Ingreso' }))
      await typeAmount(user, '100')
      await pickCategory(user, 'Sueldo')
      await user.click(screen.getByRole('radio', { name: 'diciembre' }))
      await user.click(screen.getByRole('button', { name: 'Guardar' }))

      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ budget_month: '2026-12-01' }), {})
    })

    it('a refund counts on its date and offers the previous month', async () => {
      const { onSubmit, user } = setup({ today: '2026-12-29' })
      await user.click(screen.getByRole('radio', { name: 'Ingreso' }))
      await typeAmount(user, '100')
      await pickCategory(user, 'Reembolso')

      const group = screen.getByRole('radiogroup', { name: 'Cuenta para' })
      expect(within(group).getByRole('radio', { name: 'diciembre' })).toHaveAttribute('aria-checked', 'true')
      expect(within(group).getByRole('radio', { name: 'noviembre' })).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Guardar' }))

      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ budget_month: null, refund_splits: [] }),
        {},
      )
    })

    it('a refund can be split across expense categories, with the rest unassigned', async () => {
      const { onSubmit, user } = setup()
      await user.click(screen.getByRole('radio', { name: 'Ingreso' }))
      await typeAmount(user, '1500')
      await pickCategory(user, 'Reembolso')

      // The first part proposes the whole refund.
      await user.click(screen.getByRole('button', { name: '+ Agregar categoría' }))
      await user.selectOptions(screen.getByRole('combobox', { name: 'Categoría de la parte 1' }), 'cat-gym')
      const first = screen.getByRole('textbox', { name: 'Monto de la parte 1' })
      expect(first).toHaveValue('1500.00')
      await user.clear(first)
      await user.type(first, '748')
      await user.click(screen.getByRole('radio', { name: 'Sin asignar' }))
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
        {},
      )
    })

    it('does not save a split larger than the refund', async () => {
      const { onSubmit, user } = setup()
      await user.click(screen.getByRole('radio', { name: 'Ingreso' }))
      await typeAmount(user, '100')
      await pickCategory(user, 'Reembolso')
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
      await typeAmount(user, '100')
      await pickCategory(user, 'Reembolso')
      await user.click(screen.getByRole('button', { name: '+ Agregar categoría' }))
      await user.selectOptions(screen.getByRole('combobox', { name: 'Categoría de la parte 1' }), 'cat-gym')
      await user.click(screen.getByRole('button', { name: '+ Agregar categoría' }))
      const second = screen.getByRole('combobox', { name: 'Categoría de la parte 2' })
      expect(within(second).queryByRole('option', { name: /Gimnasio/ })).not.toBeInTheDocument()
    })

    it('expenses have neither field', async () => {
      const { onSubmit, user } = setup()
      await typeAmount(user, '100')
      await pickCategory(user, 'Comida')
      expect(screen.queryByRole('group', { name: 'Cuenta para' })).not.toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Guardar' }))

      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ budget_month: null, refund_splits: [] }),
        {},
      )
    })
  })
})

describe('TransactionForm: what a refund brings on top of the expense', () => {
  const withOther = [...categories, category('cat-other-income', 'Otros ingresos', 'income')]

  async function refundOf(amount: string, assigned: string, props: Partial<TransactionFormProps> = {}) {
    const view = setup({ categories: withOther, ...props })
    await view.user.click(screen.getByRole('radio', { name: 'Ingreso' }))
    await typeAmount(view.user, amount)
    await pickCategory(view.user, 'Reembolso')
    await view.user.click(screen.getByRole('button', { name: '+ Agregar categoría' }))
    await view.user.selectOptions(
      screen.getByRole('combobox', { name: 'Categoría de la parte 1' }),
      'cat-food',
    )
    const part = screen.getByRole('textbox', { name: 'Monto de la parte 1' })
    await view.user.clear(part)
    await view.user.type(part, assigned)
    return view
  }

  const save = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('button', { name: 'Guardar' }))

  it('more than the expense: the rest is saved as income of the same movement', async () => {
    const { onSubmit, user } = await refundOf('300', '259')

    expect(screen.getByRole('radio', { name: 'Mandar lo que sobra a…' })).toBeChecked()
    expect(screen.getByRole('heading', { name: 'Sobrante' })).toBeInTheDocument()
    expect(screen.getByText('$41.00')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Categoría del sobrante: Otros ingresos' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('radiogroup', { name: 'El sobrante cuenta para' })).toBeInTheDocument()
    await save(user)

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        amount_cents: 30000,
        category_id: 'cat-refund',
        refund_splits: [{ category_id: 'cat-food', amount_cents: 25900 }],
      }),
      { incomeParts: [{ category_id: 'cat-other-income', amount_cents: 4100 }] },
    )
  })

  it.each([
    ['exactly the expense', '259'],
    ['less than the expense', '200'],
  ])('%s: nothing is left to choose', async (_, amount) => {
    const { onSubmit, user } = await refundOf(amount, amount)

    expect(screen.queryByRole('heading', { name: 'Sobrante' })).not.toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'Sin asignar' })).not.toBeInTheDocument()
    await save(user)

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        refund_splits: [{ category_id: 'cat-food', amount_cents: Number(amount) * 100 }],
      }),
      {},
    )
  })

  it('"Sin asignar" leaves the rest in the refund', async () => {
    const { onSubmit, user } = await refundOf('300', '259')
    await user.click(screen.getByRole('radio', { name: 'Sin asignar' }))

    expect(screen.getByText(/Sin asignar: \$41\.00/)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Sobrante' })).not.toBeInTheDocument()
    await save(user)

    expect(onSubmit).toHaveBeenCalledWith(expect.anything(), {})
  })

  const saved = (extra: Partial<Transaction>): Transaction => ({
    ...base,
    id: 'tx-9',
    type: 'income',
    amount_cents: 30000,
    occurred_on: '2026-12-12',
    account_id: 'acc-debit',
    to_account_id: null,
    category_id: 'cat-refund',
    description: null,
    merchant: null,
    note: null,
    status: 'confirmed',
    source: 'manual',
    email_message_id: null,
    sources: [],
    possible_duplicate_of: null,
    budget_month: null,
    refund_splits: [{ category_id: 'cat-food', amount_cents: 25900 }],
    concept: null,
    ...extra,
  })

  it('a saved refund left unassigned opens that way', async () => {
    const { onSubmit, user } = setup({ categories: withOther, initial: saved({}) })

    expect(screen.getByRole('radio', { name: 'Sin asignar' })).toBeChecked()
    await save(user)
    expect(onSubmit).toHaveBeenCalledWith(expect.anything(), {})
  })

  it('a saved part opens as it was, and can go back to unassigned', async () => {
    const initial = saved({
      income_parts: [{ category_id: 'cat-salary', amount_cents: 4100 }],
    })
    const { onSubmit, user } = setup({ categories: withOther, initial })

    expect(
      screen.getByRole('button', { name: 'Categoría del sobrante: Sueldo' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Sin asignar' }))
    await save(user)

    expect(onSubmit).toHaveBeenCalledWith(expect.anything(), { incomeParts: [] })
  })
})
