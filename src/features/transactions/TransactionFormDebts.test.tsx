import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { TransactionDebts } from '../../data/people'
import type { Account, Category, DebtBalance, Person, Transaction } from '../../lib/types'
import { pickCategory } from '../../test/pickCategory'
import { typeAmount } from '../../test/typeAmount'
import { resolvePrefill } from '../people/debtEntry'
import { TransactionForm, type TransactionFormProps } from './TransactionForm'

// Fake test data only.
const NOW = '2026-12-01T00:00:00Z'
const accounts = [
  { id: 'acc-debit', name: 'Débito', type: 'debit', archived: false, statement_day: null },
] as Account[]

const category = (id: string, name: string, kind: Category['kind'], extra: Partial<Category> = {}) =>
  ({
    id,
    name,
    kind,
    archived: false,
    is_refund: false,
    is_fixed: false,
    role: null,
    sort_order: 0,
    ...extra,
  }) as Category
const categories = [
  category('cat-food', 'Comida', 'expense'),
  category('cat-fun', 'Entretenimiento', 'expense'),
  category('cat-loans', 'Préstamos', 'expense', { role: 'loans' }),
  category('cat-pay', 'Pago de deuda', 'expense', { role: 'debt_settlement' }),
  category('cat-salary', 'Sueldo', 'income'),
  category('cat-other', 'Otros ingresos', 'income'),
  category('cat-refund', 'Reembolso', 'income', { is_refund: true }),
  category('cat-collect', 'Cobro de deuda', 'income', { role: 'debt_settlement' }),
]

const person = (id: string, name: string): Person => ({
  id,
  user_id: 'u',
  name,
  archived: false,
  created_at: NOW,
  updated_at: NOW,
})
const people = [person('ana', 'Persona Uno'), person('beto', 'Persona Dos')]

function debt(id: string, fields: Partial<DebtBalance> = {}): DebtBalance {
  const amount = fields.amount_cents ?? 30000
  const paid = fields.paid_cents ?? 0
  return {
    id,
    user_id: 'u',
    person_id: 'ana',
    direction: 'owed_to_me',
    i_owe_kind: null,
    amount_cents: amount,
    description: null,
    occurred_on: '2026-12-01',
    transaction_id: 'tx-dinner',
    category_id: null,
    created_at: NOW,
    paid_cents: paid,
    pending_cents: amount - paid,
    transaction_description: 'Cena de prueba',
    transaction_merchant: null,
    transaction_category_id: 'cat-food',
    transaction_amount_cents: 90000,
    ...fields,
  }
}

function setup(props: Partial<TransactionFormProps> = {}) {
  const onSubmit = vi.fn()
  render(
    <TransactionForm
      accounts={accounts}
      categories={categories}
      defaultAccountId="acc-debit"
      today="2026-12-16"
      people={people}
      onSubmit={onSubmit}
      {...props}
    />,
  )
  return { onSubmit, user: userEvent.setup() }
}

const save = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Guardar' }))

describe('¿Alguien te debe parte?', () => {
  it('splits an expense between you and several people', async () => {
    const { onSubmit, user } = setup()
    await typeAmount(user, '900')
    await pickCategory(user, 'Comida')
    await user.click(screen.getByRole('button', { name: '¿Alguien te debe parte?' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Persona de la parte 1' }), 'ana')
    await user.type(screen.getByRole('textbox', { name: 'Monto de la parte 1' }), '300')
    expect(screen.getByText('Te toca $600.00')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '+ Agregar persona' }))
    expect(screen.getByRole('textbox', { name: 'Monto de la parte 2' })).toHaveValue('600.00')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Persona de la parte 2' }), 'beto')
    await user.click(screen.getByRole('button', { name: 'Dividir en partes iguales' }))
    expect(screen.getByText('Te toca $300.00')).toBeInTheDocument()

    await save(user)
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ type: 'expense', amount_cents: 90000 }), {
      shares: [
        { person_id: 'ana', amount_cents: 30000 },
        { person_id: 'beto', amount_cents: 30000 },
      ],
    })
  })

  it('"Todo" gives the last person what is still yours', async () => {
    const { onSubmit, user } = setup()
    await typeAmount(user, '900')
    await pickCategory(user, 'Comida')
    await user.click(screen.getByRole('button', { name: '¿Alguien te debe parte?' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Persona de la parte 1' }), 'ana')
    await user.click(screen.getByRole('button', { name: 'Todo lo que queda a Persona Uno' }))
    expect(screen.getByRole('textbox', { name: 'Monto de la parte 1' })).toHaveValue('900.00')

    const first = screen.getByRole('textbox', { name: 'Monto de la parte 1' })
    await user.clear(first)
    await user.type(first, '300')
    await user.click(screen.getByRole('button', { name: '+ Agregar persona' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Persona de la parte 2' }), 'beto')
    await user.clear(screen.getByRole('textbox', { name: 'Monto de la parte 2' }))
    await user.click(screen.getByRole('button', { name: 'Todo lo que queda a Persona Dos' }))
    expect(screen.getByRole('textbox', { name: 'Monto de la parte 2' })).toHaveValue('600.00')
    expect(screen.getByText('Te toca $0.00')).toBeInTheDocument()

    await save(user)
    expect(onSubmit.mock.calls[0][1]).toEqual({
      shares: [
        { person_id: 'ana', amount_cents: 30000 },
        { person_id: 'beto', amount_cents: 60000 },
      ],
    })
  })

  it('does not save people owing more than the expense', async () => {
    const { onSubmit, user } = setup()
    await typeAmount(user, '100')
    await pickCategory(user, 'Comida')
    await user.click(screen.getByRole('button', { name: '¿Alguien te debe parte?' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Persona de la parte 1' }), 'ana')
    await user.type(screen.getByRole('textbox', { name: 'Monto de la parte 1' }), '150')
    expect(screen.getByText('Repartiste $50.00 de más')).toBeInTheDocument()
    await save(user)
    expect(screen.getByRole('alert')).toHaveTextContent('Lo que te deben pasa del gasto por $50.00.')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('keeps a share someone already paid', async () => {
    const initial = {
      id: 'tx-dinner',
      type: 'expense',
      amount_cents: 90000,
      occurred_on: '2026-12-01',
      account_id: 'acc-debit',
      to_account_id: null,
      category_id: 'cat-food',
      description: 'Cena de prueba',
      note: null,
      budget_month: null,
      refund_splits: [],
    } as unknown as Transaction
    const initialDebts: TransactionDebts = {
      shares: [debt('share', { paid_cents: 10000 })],
      payments: [],
      paidDebts: [],
    }
    const { onSubmit, user } = setup({ initial, initialDebts })
    expect(screen.getByRole('button', { name: 'Quitar la parte 1' })).toBeDisabled()
    expect(screen.getByText('Persona Uno ya te pagó $100.00')).toBeInTheDocument()
    const share = screen.getByRole('textbox', { name: 'Monto de la parte 1' })
    await user.clear(share)
    await user.type(share, '50')
    await save(user)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Una parte no puede ser menor que lo que ya te pagaron ($100.00).',
    )
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('"Ligar un cargo" opens a saved expense with the person added after its shares', async () => {
    const initial = {
      id: 'tx-dinner',
      type: 'expense',
      amount_cents: 90000,
      occurred_on: '2026-12-01',
      account_id: 'acc-debit',
      to_account_id: null,
      category_id: 'cat-food',
      description: 'Cena de prueba',
      note: null,
      budget_month: null,
      refund_splits: [],
    } as unknown as Transaction
    const initialDebts: TransactionDebts = {
      shares: [debt('share', { amount_cents: 30000 })],
      payments: [],
      paidDebts: [],
    }
    const prefill = resolvePrefill({ kind: 'share', personId: 'beto' }, categories, [])
    const { onSubmit, user } = setup({ initial, initialDebts, prefill })
    expect(screen.getByRole('combobox', { name: 'Persona de la parte 1' })).toHaveValue('ana')
    expect(screen.getByRole('combobox', { name: 'Persona de la parte 2' })).toHaveValue('beto')
    // The saved movement keeps its own type and category.
    expect(screen.getByRole('radio', { name: 'Gasto' })).toBeChecked()

    // "Todo": what Persona Uno does not owe.
    await user.click(screen.getByRole('button', { name: 'Todo lo que queda a Persona Dos' }))
    expect(screen.getByRole('textbox', { name: 'Monto de la parte 2' })).toHaveValue('600.00')
    await user.click(screen.getByRole('button', { name: 'Dividir en partes iguales' }))
    await save(user)
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ amount_cents: 90000, category_id: 'cat-food' }),
      {
        shares: [
          { person_id: 'ana', amount_cents: 30000 },
          { person_id: 'beto', amount_cents: 30000 },
        ],
      },
    )
  })

  it('sends no debt changes for an expense nobody owes', async () => {
    const { onSubmit, user } = setup()
    await typeAmount(user, '50')
    await pickCategory(user, 'Comida')
    await save(user)
    expect(onSubmit.mock.calls[0][1]).toEqual({})
  })
})

describe('Préstamos', () => {
  it('"Le presté" opens an expense in Préstamos owed in full', async () => {
    const prefill = resolvePrefill({ kind: 'loan', personId: 'ana' }, categories, [])
    const { onSubmit, user } = setup({ prefill })
    expect(screen.getByRole('heading', { name: '¿A quién le prestaste?' })).toBeInTheDocument()
    await typeAmount(user, '1000')
    expect(screen.getByRole('textbox', { name: 'Monto de la parte 1' })).toHaveValue('1000.00')
    await save(user)
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ category_id: 'cat-loans', amount_cents: 100000 }),
      { shares: [{ person_id: 'ana', amount_cents: 100000 }] },
    )
  })

  it('a loan needs to say who it went to', async () => {
    const { onSubmit, user } = setup()
    await typeAmount(user, '1000')
    await pickCategory(user, 'Préstamos')
    await save(user)
    expect(screen.getByRole('alert')).toHaveTextContent('Elige a quién le prestaste.')
    expect(onSubmit).not.toHaveBeenCalled()
  })
})

describe('Pago de deuda', () => {
  const openDebts = [
    debt('dinner', { paid_cents: 10000, occurred_on: '2026-11-20' }),
    debt('lunch', { amount_cents: 15000, occurred_on: '2026-12-02', transaction_id: 'tx-lunch', transaction_category_id: 'cat-fun', transaction_description: 'Comida de prueba' }),
    debt('noted', { person_id: 'beto', transaction_id: null, amount_cents: 40000, description: 'Préstamo de antes' }),
    debt('borrowed', { person_id: 'beto', direction: 'i_owe', transaction_id: null, i_owe_kind: 'borrowed', amount_cents: 50000, description: 'Me prestó' }),
  ]

  it('a payment from someone who owes part of expenses is a refund split to them', async () => {
    const { onSubmit, user } = setup({ openDebts })
    await user.click(screen.getByRole('radio', { name: 'Ingreso' }))
    await typeAmount(user, '250')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Te pagó' }), 'ana')
    // The debts decide the category: there is none to choose.
    expect(screen.queryByRole('button', { name: /^Categoría/ })).toBeNull()
    expect(paid('Cena de prueba')).toHaveValue('200.00')
    expect(paid('Comida de prueba')).toHaveValue('50.00')
    expect(screen.getByText('Queda pendiente $100.00')).toBeInTheDocument()
    await save(user)
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'income',
        category_id: 'cat-refund',
        refund_splits: [
          { category_id: 'cat-food', amount_cents: 20000 },
          { category_id: 'cat-fun', amount_cents: 5000 },
        ],
      }),
      {
        payments: [
          { debt_id: 'dinner', amount_cents: 20000 },
          { debt_id: 'lunch', amount_cents: 5000 },
        ],
      },
    )
  })

  const paid = (title: string) =>
    screen.getByRole('textbox', { name: new RegExp(`^Cuánto va a ${title}`) })

  // Persona Uno owes 200.00 of the dinner, 150.00 of the lunch and this one.
  const mixedDebts = [
    ...openDebts,
    debt('ana-noted', { transaction_id: null, amount_cents: 40000, occurred_on: '2026-12-03', description: 'Anotada' }),
  ]
  async function payAs(user: ReturnType<typeof userEvent.setup>, amount: string) {
    await user.click(screen.getByRole('radio', { name: 'Ingreso' }))
    await typeAmount(user, amount)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Te pagó' }), 'ana')
  }

  it('two debts of expenses with money left over: income by default, or the category you choose', async () => {
    const { onSubmit, user } = setup({ openDebts })
    await payAs(user, '400')
    expect(screen.getByRole('heading', { name: 'Sobrante' })).toBeInTheDocument()
    expect(screen.getByText('$50.00')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Categoría del sobrante: Otros ingresos' })).toBeInTheDocument()
    await save(user)
    expect(onSubmit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        amount_cents: 40000,
        category_id: 'cat-refund',
        refund_splits: [
          { category_id: 'cat-food', amount_cents: 20000 },
          { category_id: 'cat-fun', amount_cents: 15000 },
        ],
      }),
      {
        payments: [
          { debt_id: 'dinner', amount_cents: 20000 },
          { debt_id: 'lunch', amount_cents: 15000 },
        ],
        incomeParts: [{ category_id: 'cat-other', amount_cents: 5000 }],
      },
    )

    await user.click(screen.getByRole('button', { name: 'Categoría del sobrante: Otros ingresos' }))
    await user.click(screen.getByRole('option', { name: 'Sueldo' }))
    await save(user)
    expect(onSubmit.mock.lastCall?.[1].incomeParts).toEqual([{ category_id: 'cat-salary', amount_cents: 5000 }])
  })

  it('mixed debts: the one without a movement stays out of the refund', async () => {
    const { onSubmit, user } = setup({ openDebts: mixedDebts })
    await payAs(user, '750')
    expect(screen.getByText('Queda saldado')).toBeInTheDocument()
    await save(user)
    const [input, debts] = onSubmit.mock.calls[0]
    expect(input.refund_splits).toEqual([
      { category_id: 'cat-food', amount_cents: 20000 },
      { category_id: 'cat-fun', amount_cents: 15000 },
    ])
    expect(debts.incomeParts).toEqual([{ category_id: 'cat-collect', amount_cents: 40000 }])
  })

  it('the spread can be changed by hand, and always adds up', async () => {
    const { onSubmit, user } = setup({ openDebts: mixedDebts })
    await payAs(user, '300')
    expect(paid('Anotada')).toHaveValue('')
    // Unmarking the dinner sends its money to the next debts.
    await user.click(screen.getByRole('checkbox', { name: /Cena de prueba/ }))
    expect(paid('Comida de prueba')).toHaveValue('150.00')
    expect(paid('Anotada')).toHaveValue('150.00')
    await user.clear(paid('Anotada'))
    await user.type(paid('Anotada'), '100')
    expect(screen.getByText('$50.00')).toBeInTheDocument()
    await save(user)
    expect(onSubmit.mock.calls[0][1]).toEqual({
      payments: [
        { debt_id: 'lunch', amount_cents: 15000 },
        { debt_id: 'ana-noted', amount_cents: 10000 },
      ],
      incomeParts: [
        { category_id: 'cat-collect', amount_cents: 10000 },
        { category_id: 'cat-other', amount_cents: 5000 },
      ],
    })
    await user.click(screen.getByRole('button', { name: 'Reparto automático' }))
    expect(paid('Cena de prueba')).toHaveValue('200.00')
  })

  it('does not save more on a debt than it has pending', async () => {
    const { onSubmit, user } = setup({ openDebts })
    await payAs(user, '400')
    await user.clear(paid('Cena de prueba'))
    await user.type(paid('Cena de prueba'), '250')
    await save(user)
    expect(screen.getByRole('alert')).toHaveTextContent('solo le faltan $200.00')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('unlinking a payment takes its parts away', async () => {
    const initial = {
      id: 'tx-pay', type: 'income', amount_cents: 25000, occurred_on: '2026-12-10', account_id: 'acc-debit',
      to_account_id: null, category_id: 'cat-refund', description: null, merchant: null, note: null,
      budget_month: null,
      refund_splits: [{ category_id: 'cat-food', amount_cents: 20000 }],
      income_parts: [{ category_id: 'cat-salary', amount_cents: 5000 }],
    } as unknown as Transaction
    const paidDinner = debt('dinner', { amount_cents: 20000, paid_cents: 20000 })
    const { onSubmit, user } = setup({
      initial,
      initialDebts: {
        shares: [],
        payments: [{ id: 'p', user_id: 'u', debt_id: 'dinner', transaction_id: 'tx-pay', amount_cents: 20000, created_at: NOW }],
        paidDebts: [paidDinner],
      },
    })
    expect(screen.getByRole('button', { name: 'Categoría del sobrante: Sueldo' })).toBeInTheDocument()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Te pagó' }), '')
    await save(user)
    expect(onSubmit.mock.calls[0][1]).toEqual({ payments: [], incomeParts: [] })
  })

  it('a payment of a debt noted without a movement goes to "Cobro de deuda"', async () => {
    const { onSubmit, user } = setup({ openDebts })
    await user.click(screen.getByRole('radio', { name: 'Ingreso' }))
    await typeAmount(user, '400')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Te pagó' }), 'beto')
    expect(screen.getByText(/no cuenta como ingreso/)).toBeInTheDocument()
    expect(screen.getByText('Queda saldado')).toBeInTheDocument()
    await save(user)
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ category_id: 'cat-collect', refund_splits: [] }),
      { payments: [{ debt_id: 'noted', amount_cents: 40000 }] },
    )
  })

  it('paying back money you borrowed goes to "Pago de deuda"', async () => {
    const { onSubmit, user } = setup({ openDebts })
    await typeAmount(user, '200')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Le pagas a' }), 'beto')
    expect(screen.getByText(/no cuenta en tu presupuesto/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '¿Alguien te debe parte?' })).toBeNull()
    await save(user)
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'expense', category_id: 'cat-pay' }),
      { payments: [{ debt_id: 'borrowed', amount_cents: 20000 }] },
    )
  })

  it('only offers people with open debts in that direction', async () => {
    const { user } = setup({ openDebts })
    await user.click(screen.getByRole('radio', { name: 'Ingreso' }))
    const options = within(screen.getByRole('combobox', { name: 'Te pagó' })).getAllByRole('option')
    expect(options.map((o) => o.textContent)).toEqual(['Nadie', 'Persona Uno', 'Persona Dos'])
  })

  it('editing a payment keeps the split typed by hand apart and can unlink it', async () => {
    const initial = {
      id: 'tx-pay',
      type: 'income',
      status: 'confirmed',
      amount_cents: 30000,
      occurred_on: '2026-12-10',
      account_id: 'acc-debit',
      to_account_id: null,
      category_id: 'cat-refund',
      description: null,
      merchant: 'REMITENTE DE PRUEBA',
      note: null,
      budget_month: null,
      refund_splits: [
        { category_id: 'cat-food', amount_cents: 25000 },
        { category_id: 'cat-fun', amount_cents: 5000 },
      ],
    } as unknown as Transaction
    // This payment already paid 20000 of the dinner; 5000 went to Entretenimiento by hand.
    const paidDinner = debt('dinner', { paid_cents: 20000 })
    const initialDebts: TransactionDebts = {
      shares: [],
      payments: [{ id: 'p', user_id: 'u', debt_id: 'dinner', transaction_id: 'tx-pay', amount_cents: 20000, created_at: NOW }],
      paidDebts: [paidDinner],
    }
    const { onSubmit, user } = setup({
      initial,
      initialDebts,
      openDebts: [paidDinner],
      senderOtherMovements: 0,
    })
    expect(screen.getByRole('combobox', { name: 'Te pagó' })).toHaveValue('ana')
    // It already paid her: the sender was settled when it was linked.
    expect(screen.queryByRole('switch')).toBeNull()
    // It opens as it was saved: 200.00 to the dinner, the rest still a refund.
    expect(paid('Cena de prueba')).toHaveValue('200.00')
    expect(screen.getByRole('button', { name: 'Categoría del sobrante: Reembolso' })).toBeInTheDocument()

    await user.selectOptions(screen.getByRole('combobox', { name: 'Te pagó' }), '')
    await save(user)
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        refund_splits: [
          { category_id: 'cat-food', amount_cents: 5000 },
          { category_id: 'cat-fun', amount_cents: 5000 },
        ],
      }),
      { payments: [] },
    )
  })

  describe('Recordar esta cuenta', () => {
    // An imported SPEI being edited: it has a sender and pays nothing yet.
    const imported = {
      id: 'tx-spei',
      type: 'income',
      amount_cents: 40000,
      occurred_on: '2026-12-10',
      account_id: 'acc-debit',
      to_account_id: null,
      category_id: 'cat-salary',
      description: 'SPEI RECIBIDO',
      merchant: 'REMITENTE DE PRUEBA',
      note: null,
      budget_month: null,
      refund_splits: [],
    } as unknown as Transaction
    const noDebts: TransactionDebts = { shares: [], payments: [], paidDebts: [] }
    const toggleName = 'Recordar esta cuenta para Persona Dos'

    it('is on for a new sender and remembers it on save', async () => {
      const { onSubmit, user } = setup({
        initial: imported,
        initialDebts: noDebts,
        openDebts,
        senderOtherMovements: 0,
      })
      expect(screen.queryByRole('switch')).toBeNull()
      await user.selectOptions(screen.getByRole('combobox', { name: 'Te pagó' }), 'beto')
      expect(screen.getByRole('switch', { name: toggleName })).toBeChecked()
      await save(user)
      expect(onSubmit).toHaveBeenCalledWith(expect.anything(), {
        payments: [{ debt_id: 'noted', amount_cents: 40000 }],
        rememberSender: true,
      })
    })

    it('starts off for a sender with other movements, like an allowance', async () => {
      const { onSubmit, user } = setup({
        initial: imported,
        initialDebts: noDebts,
        openDebts,
        senderOtherMovements: 1,
      })
      await user.selectOptions(screen.getByRole('combobox', { name: 'Te pagó' }), 'beto')
      const toggle = screen.getByRole('switch', { name: toggleName })
      expect(toggle).not.toBeChecked()
      expect(toggle).toHaveAccessibleDescription(
        'Esta cuenta ya tiene 1 movimiento que no es pago de deudas.',
      )
      await save(user)
      expect(onSubmit).toHaveBeenCalledWith(expect.anything(), {
        payments: [{ debt_id: 'noted', amount_cents: 40000 }],
      })
    })

    it('starts off for a sender remembered for someone else, and can take it over', async () => {
      const { onSubmit, user } = setup({
        initial: imported,
        initialDebts: noDebts,
        openDebts,
        senders: [{ user_id: 'u', sender_key: 'remitente de prueba', person_id: 'ana', created_at: NOW }],
        senderOtherMovements: 0,
      })
      await user.selectOptions(screen.getByRole('combobox', { name: 'Te pagó' }), 'beto')
      const toggle = screen.getByRole('switch', { name: toggleName })
      expect(toggle).not.toBeChecked()
      expect(toggle).toHaveAccessibleDescription(/Ya está recordada para Persona Uno/)
      await user.click(toggle)
      await save(user)
      expect(onSubmit).toHaveBeenCalledWith(expect.anything(), {
        payments: [{ debt_id: 'noted', amount_cents: 40000 }],
        rememberSender: true,
      })
    })

    it('is not offered for a sender already remembered for that person', async () => {
      const { user } = setup({
        initial: imported,
        initialDebts: noDebts,
        openDebts,
        senders: [{ user_id: 'u', sender_key: 'remitente de prueba', person_id: 'beto', created_at: NOW }],
        senderOtherMovements: 0,
      })
      await user.selectOptions(screen.getByRole('combobox', { name: 'Te pagó' }), 'beto')
      expect(screen.queryByRole('switch')).toBeNull()
    })

    it('is not offered for a new manual movement', async () => {
      const { user } = setup({ openDebts, senderOtherMovements: 0 })
      await user.click(screen.getByRole('radio', { name: 'Ingreso' }))
      await user.selectOptions(screen.getByRole('combobox', { name: 'Te pagó' }), 'beto')
      expect(screen.queryByRole('switch')).toBeNull()
    })
  })
})
