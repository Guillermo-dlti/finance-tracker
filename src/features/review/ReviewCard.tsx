import { useState, type FormEvent } from 'react'
import { formatShortDate } from '../../lib/dates'
import { centsToInput, formatCents, parseAmountToCents } from '../../lib/money'
import { IncomeBudgetFields } from '../transactions/IncomeBudgetFields'
import { budgetMonthFromDb, resolveBudgetMonth } from '../transactions/budgetMonth'
import {
  splitRowsFromDb,
  splitsToDb,
  type SplitRow,
} from '../transactions/refundSplits'
import {
  TRANSACTION_TYPE_LABELS,
  type Account,
  type Category,
  type RefundSplit,
  type ReviewTransaction,
  type Transaction,
} from '../../lib/types'

export interface ReviewCardProps {
  transaction: ReviewTransaction
  account?: Account
  toAccount?: Account
  categories: Category[]
  /** Manual transaction this import may duplicate. */
  duplicate?: Transaction
  /** Card payment without amount: suggested amount and where it comes from. */
  suggestedCents?: number | null
  suggestionNote?: string
  busy?: boolean
  error?: string | null
  onConfirm: (input: {
    amount_cents: number
    category_id: string | null
    budget_month: string | null
    refund_splits: RefundSplit[]
  }) => void
  onDiscard: () => void
}

export function ReviewCard({
  transaction: t,
  account,
  toAccount,
  categories,
  duplicate,
  suggestedCents,
  suggestionNote,
  busy = false,
  error,
  onConfirm,
  onDiscard,
}: ReviewCardProps) {
  // null = not edited: show the imported amount or, for card payments, the suggestion.
  const [editedAmount, setEditedAmount] = useState<string | null>(null)
  const [categoryId, setCategoryId] = useState<string>(t.category_id ?? '')
  const [budgetMonth, setBudgetMonth] = useState<string | null>(budgetMonthFromDb(t.budget_month))
  const [splitRows, setSplitRows] = useState<SplitRow[]>(splitRowsFromDb(t.refund_splits))
  const [validationError, setValidationError] = useState<string | null>(null)

  const isTransfer = t.type === 'transfer'
  const isRefund =
    t.type === 'income' && Boolean(categories.find((c) => c.id === categoryId)?.is_refund)
  const initialCents = t.amount_cents ?? suggestedCents ?? null
  const amount = editedAmount ?? (initialCents ? centsToInput(initialCents) : '')
  const categoryOptions = categories
    .filter((c) => c.kind === t.type)
    .filter((c) => !c.archived || c.id === categoryId)
  const title = t.description || t.merchant || TRANSACTION_TYPE_LABELS[t.type]
  const where = isTransfer
    ? `${account?.name ?? '?'} → ${toAccount?.name ?? '?'}`
    : (account?.name ?? '?')
  const sign = t.type === 'expense' ? '−' : t.type === 'income' ? '+' : ''
  const amountId = `review-amount-${t.id}`
  const categoryFieldId = `review-category-${t.id}`

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cents = parseAmountToCents(amount)
    if (!cents || cents <= 0) return setValidationError('Escribe un monto mayor a cero.')
    if (!isTransfer && !categoryId) return setValidationError('Elige una categoría.')
    const split = isRefund ? splitsToDb(splitRows, cents) : { splits: [] }
    if ('error' in split) return setValidationError(split.error)
    setValidationError(null)
    onConfirm({
      amount_cents: cents,
      category_id: isTransfer ? null : categoryId,
      budget_month:
        t.type === 'income' ? resolveBudgetMonth(t.occurred_on, isRefund, budgetMonth) : null,
      refund_splits: split.splits,
    })
  }

  const shownError = validationError ?? error

  return (
    <li className="review-card">
      <form className="review-card__form" onSubmit={handleSubmit} noValidate>
        <div className="review-card__header">
          <div className="review-card__text">
            <span className="review-card__title">{title}</span>
            <span className="review-card__subtitle">
              {TRANSACTION_TYPE_LABELS[t.type]} · {where} · {formatShortDate(t.occurred_on)}
            </span>
          </div>
          {t.amount_cents !== null && (
            <span className={`tx-row__amount tx-row__amount--${t.type}`}>
              {sign}
              {formatCents(t.amount_cents)}
            </span>
          )}
        </div>

        {duplicate && (
          <p className="review-card__warning" role="note">
            Posible duplicado de: {duplicate.description || 'movimiento manual'} ·{' '}
            {formatCents(duplicate.amount_cents)} · {formatShortDate(duplicate.occurred_on)}
          </p>
        )}

        <div className="review-card__fields">
          <div className="field">
            <label className="field__label" htmlFor={amountId}>
              Monto
            </label>
            <input
              id={amountId}
              className="field__input"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={amount}
              aria-describedby={suggestionNote ? `${amountId}-hint` : undefined}
              onChange={(e) => setEditedAmount(e.target.value)}
            />
            {suggestionNote && (
              <span id={`${amountId}-hint`} className="field__hint">
                {suggestionNote}
              </span>
            )}
          </div>

          {!isTransfer && (
            <label className="field" htmlFor={categoryFieldId}>
              <span className="field__label">
                Categoría{t.category_id && categoryId === t.category_id ? ' (sugerida)' : ''}
              </span>
              <select
                id={categoryFieldId}
                className="field__input"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="">Elige una categoría</option>
                {categoryOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {t.type === 'income' && categoryId && (
            <IncomeBudgetFields
              idPrefix={`review-${t.id}`}
              date={t.occurred_on}
              isRefund={isRefund}
              budgetMonth={budgetMonth}
              onBudgetMonthChange={setBudgetMonth}
              categories={categories}
              refundCents={parseAmountToCents(amount)}
              splits={splitRows}
              onSplitsChange={setSplitRows}
            />
          )}
        </div>

        {shownError && (
          <p className="alert" role="alert">
            {shownError}
          </p>
        )}

        <div className="review-card__actions">
          <button
            type="button"
            className={`button ${duplicate ? 'button--danger' : 'button--secondary'}`}
            disabled={busy}
            onClick={onDiscard}
          >
            {duplicate ? 'Es duplicado, descartar' : 'Descartar'}
          </button>
          <button type="submit" className="button button--primary" disabled={busy}>
            Confirmar
          </button>
        </div>
      </form>
    </li>
  )
}
