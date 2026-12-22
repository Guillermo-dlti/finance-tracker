import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef } from 'react'
import { pickCategory } from '../../test/pickCategory'
import { describe, expect, it, vi } from 'vitest'
import type { Account, Category, ReviewTransaction, Transaction } from '../../lib/types'
import { ReviewCard, type ReviewCardHandle, type ReviewCardProps } from './ReviewCard'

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

const debit = account('acc-debit', 'Débito')
const credit = account('acc-credit', 'Crédito', { type: 'credit', statement_day: 4 })
const categories = [
  category('cat-food', 'Comida', 'expense'),
  category('cat-other', 'Otros', 'expense'),
  category('cat-salary', 'Sueldo', 'income'),
  { ...category('cat-refund', 'Reembolso', 'income'), is_refund: true },
]

const imported = (extra: Partial<ReviewTransaction> = {}): ReviewTransaction => ({
  ...base,
  id: 'tx-1',
  type: 'expense',
  amount_cents: 123450,
  occurred_on: '2027-01-03',
  account_id: 'acc-credit',
  to_account_id: null,
  category_id: null,
  description: 'CAFETERIA EJEMPLO SA',
  merchant: 'CAFETERIA EJEMPLO SA',
  note: null,
  status: 'pending_review',
  source: 'gmail',
  email_message_id: 'msg-1',
  sources: ['gmail'],
  possible_duplicate_of: null,
  budget_month: null,
  refund_splits: [],
  concept: null,
  ...extra,
})

function setup(props: Partial<ReviewCardProps> = {}) {
  const onConfirm = vi.fn()
  const onDiscard = vi.fn()
  render(
    <div>
      <ReviewCard
        transaction={imported()}
        account={credit}
        categories={categories}
        onConfirm={onConfirm}
        onDiscard={onDiscard}
        {...props}
      />
    </div>,
  )
  return { onConfirm, onDiscard, user: userEvent.setup() }
}

describe('ReviewCard', () => {
  it('confirms with the suggested category and the imported amount', async () => {
    const { onConfirm, user } = setup({ transaction: imported({ category_id: 'cat-food' }) })

    expect(screen.getByRole('button', { name: 'Categoría (sugerida): Comida' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))

    expect(onConfirm).toHaveBeenCalledWith({ amount_cents: 123450, category_id: 'cat-food', budget_month: null, refund_splits: [] })
  })

  it('lets correcting the category and the amount', async () => {
    const { onConfirm, user } = setup({ transaction: imported({ category_id: 'cat-food' }) })

    await pickCategory(user, 'Otros')
    const amount = screen.getByRole('textbox', { name: 'Monto' })
    await user.clear(amount)
    await user.type(amount, '99.90')
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))

    expect(onConfirm).toHaveBeenCalledWith({ amount_cents: 9990, category_id: 'cat-other', budget_month: null, refund_splits: [] })
  })

  it('asks for a category when there is no suggestion', async () => {
    const { onConfirm, user } = setup()

    await user.click(screen.getByRole('button', { name: 'Confirmar' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Elige una categoría.')
    expect(onConfirm).not.toHaveBeenCalled()
    // Only expense categories are offered for an expense.
    await user.click(screen.getByRole('button', { name: 'Categoría: sin elegir' }))
    expect(screen.getByRole('option', { name: 'Comida' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Sueldo' })).not.toBeInTheDocument()
  })

  it('confirms from a swipe with the same checks as the button', async () => {
    const ref = createRef<ReviewCardHandle>()
    const { onConfirm } = setup({ ref })
    let result: boolean | Promise<boolean> = true
    act(() => {
      result = ref.current!.confirm()
    })
    expect(result).toBe(false)
    expect(screen.getByRole('alert')).toHaveTextContent('Elige una categoría.')
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('a swipe confirms a card that has everything, with its values', () => {
    const ref = createRef<ReviewCardHandle>()
    const { onConfirm } = setup({ ref, transaction: imported({ category_id: 'cat-food' }) })
    act(() => {
      expect(ref.current!.confirm()).toBe(true)
    })
    expect(onConfirm).toHaveBeenCalledWith({ amount_cents: 123450, category_id: 'cat-food', budget_month: null, refund_splits: [] })
  })

  it('discards', async () => {
    const { onDiscard, user } = setup()
    await user.click(screen.getByRole('button', { name: 'Descartar' }))
    expect(onDiscard).toHaveBeenCalled()
  })

  it('warns about a possible duplicate', async () => {
    const manual = { ...imported(), id: 'tx-manual', source: 'manual', status: 'confirmed' }
    const { onDiscard, user } = setup({
      transaction: imported({ possible_duplicate_of: 'tx-manual' }),
      duplicate: { ...manual, description: 'Café', amount_cents: 123450 } as Transaction,
    })

    expect(screen.getByRole('note')).toHaveTextContent('Posible duplicado de: Café')
    await user.click(screen.getByRole('button', { name: 'Es duplicado, descartar' }))
    expect(onDiscard).toHaveBeenCalled()
  })

  it('prefills a card payment with the suggested amount, without category', async () => {
    const payment = imported({
      type: 'transfer',
      amount_cents: null,
      account_id: 'acc-debit',
      to_account_id: 'acc-credit',
      description: 'Pago de tarjeta',
      merchant: null,
    })
    const { onConfirm, user } = setup({
      transaction: payment,
      account: debit,
      toAccount: credit,
      suggestedCents: 500000,
      suggestionNote: 'Sugerido: saldo del periodo 5 dic – 4 ene',
    })

    expect(screen.getByText('Sugerido: saldo del periodo 5 dic – 4 ene')).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: 'Categoría' })).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Monto' })).toHaveValue('5000.00')
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))

    expect(onConfirm).toHaveBeenCalledWith({ amount_cents: 500000, category_id: null, budget_month: null, refund_splits: [] })
  })

  it('does not confirm a card payment without amount', async () => {
    const { onConfirm, user } = setup({
      transaction: imported({
        type: 'transfer',
        amount_cents: null,
        account_id: 'acc-debit',
        to_account_id: 'acc-credit',
      }),
      account: debit,
      toAccount: credit,
      suggestedCents: null,
    })

    await user.click(screen.getByRole('button', { name: 'Confirmar' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Escribe un monto mayor a cero.')
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('an imported SPEI on the 30th counts for next month unless corrected', async () => {
    const { onConfirm, user } = setup({
      transaction: imported({
        type: 'income',
        account_id: 'acc-debit',
        occurred_on: '2026-12-30',
        category_id: 'cat-salary',
      }),
      account: debit,
    })

    const group = screen.getByRole('radiogroup', { name: 'Cuenta para' })
    expect(within(group).getByRole('radio', { name: 'enero' })).toHaveAttribute('aria-checked', 'true')
    await user.click(within(group).getByRole('radio', { name: 'diciembre' }))
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))

    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({ budget_month: '2026-12-01', refund_splits: [] }),
    )
  })

  it('a suggested split is shown and can be confirmed as is', async () => {
    const { onConfirm, user } = setup({
      transaction: imported({
        type: 'income',
        account_id: 'acc-debit',
        occurred_on: '2026-12-12',
        amount_cents: 150000,
        category_id: 'cat-refund',
        refund_splits: [
          { category_id: 'cat-food', amount_cents: 74800 },
          { category_id: 'cat-other', amount_cents: 75200 },
        ],
      }),
      account: debit,
    })

    expect(screen.getByRole('combobox', { name: 'Categoría de la parte 2' })).toHaveValue('cat-other')
    expect(screen.getByText(/Sin asignar: \$0\.00/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))

    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({
        refund_splits: [
          { category_id: 'cat-food', amount_cents: 74800 },
          { category_id: 'cat-other', amount_cents: 75200 },
        ],
      }),
    )
  })

  it('a refund can be split into the expense category it pays back', async () => {
    const { onConfirm, user } = setup({
      transaction: imported({
        type: 'income',
        account_id: 'acc-debit',
        occurred_on: '2026-12-12',
        category_id: 'cat-refund',
      }),
      account: debit,
    })

    await user.click(screen.getByRole('button', { name: '+ Agregar categoría' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Categoría de la parte 1' }), 'cat-food')
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))

    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({
        budget_month: null,
        refund_splits: [{ category_id: 'cat-food', amount_cents: 123450 }],
      }),
    )
  })

  it('says where the movement arrived from', () => {
    setup({ transaction: imported({ source: 'wallet', sources: ['wallet', 'gmail'] }) })
    expect(screen.getByLabelText('Llegó por: Wallet · Correo')).toHaveTextContent('Wallet · Correo')
  })

  it('asks for the account of a Wallet payment that arrived without one', async () => {
    const { onConfirm, user } = setup({
      transaction: imported({ account_id: null, category_id: 'cat-food', source: 'wallet', sources: ['wallet'] }),
      account: undefined,
      accounts: [debit, credit, account('acc-old', 'Vieja', { archived: true })],
    })

    expect(screen.getByText(/Sin cuenta/)).toBeInTheDocument()
    const picker = screen.getByRole('combobox', { name: 'Cuenta' })
    expect(screen.queryByRole('option', { name: 'Vieja' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Confirmar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Elige una cuenta.')
    expect(onConfirm).not.toHaveBeenCalled()

    await user.selectOptions(picker, 'acc-debit')
    expect(screen.getByText(/Débito/, { selector: '.review-card__subtitle' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))
    expect(onConfirm).toHaveBeenCalledWith({
      amount_cents: 123450,
      category_id: 'cat-food',
      budget_month: null,
      refund_splits: [],
      account_id: 'acc-debit',
    })
  })

  it('does not offer the account picker when the account is known', () => {
    setup({ accounts: [debit, credit] })
    expect(screen.queryByRole('combobox', { name: 'Cuenta' })).not.toBeInTheDocument()
  })
})
