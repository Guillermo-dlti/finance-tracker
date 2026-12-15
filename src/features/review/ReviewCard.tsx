import { useImperativeHandle, useState, type FormEvent, type Ref } from 'react'
import { CategoryRow } from '../../components/CategoryPicker'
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

/** Lets a swipe confirm with the card's current values (same checks as the button). */
export interface ReviewCardHandle {
  /** False when something is missing (the card shows what); else the save's outcome. */
  confirm: () => boolean | Promise<boolean>
}

export interface ReviewCardProps {
  ref?: Ref<ReviewCardHandle>
  transaction: ReviewTransaction
  account?: Account
  toAccount?: Account
  categories: Category[]
  /** Categories of the latest transactions, newest first: the picker's recents. */
  recentCategoryIds?: (string | null)[]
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
  }) => void | Promise<boolean>
  onDiscard: () => void
}

export function ReviewCard({
  ref,
  transaction: t,
  account,
  toAccount,
  categories,
  recentCategoryIds = [],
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

  function fail(message: string): false {
    setValidationError(message)
    return false
  }

  function confirm(): boolean | Promise<boolean> {
    const cents = parseAmountToCents(amount)
    if (!cents || cents <= 0) return fail('Escribe un monto mayor a cero.')
    if (!isTransfer && !categoryId) return fail('Elige una categoría.')
    const split = isRefund ? splitsToDb(splitRows, cents) : { splits: [] }
    if ('error' in split) return fail(split.error)
    setValidationError(null)
    const saved = onConfirm({
      amount_cents: cents,
      category_id: isTransfer ? null : categoryId,
      budget_month:
        t.type === 'income' ? resolveBudgetMonth(t.occurred_on, isRefund, budgetMonth) : null,
      refund_splits: split.splits,
    })
    return saved ?? true
  }

  useImperativeHandle(ref, () => ({ confirm }))

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void confirm()
  }

  const shownError = validationError ?? error

  return (
    <div className="review-card">
      <form className="review-card__form" onSubmit={handleSubmit} noValidate>
        <div className="review-card__header">
          <div className="review-card__text">
            <span className="review-card__title">{title}</span>
            <span className="review-card__subtitle">
              {TRANSACTION_TYPE_LABELS[t.type]} · {where} · {formatShortDate(t.occurred_on)}
            </span>
          </div>
          {t.amount_cents !== null && (
            <span className={`review-card__amount review-card__amount--${t.type}`}>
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

        <section className="section">
          <div className="group">
            <label className="row field-row">
              <span className="row__title field-row__label">Monto</span>
              <input
                id={amountId}
                className="field-row__input"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                aria-label="Monto"
                value={amount}
                aria-describedby={suggestionNote ? `${amountId}-hint` : undefined}
                onChange={(e) => setEditedAmount(e.target.value)}
              />
            </label>
            {!isTransfer && (
              <CategoryRow
                note={t.category_id && categoryId === t.category_id ? 'sugerida' : undefined}
                options={categoryOptions}
                recentIds={recentCategoryIds}
                value={categoryId || null}
                onChange={setCategoryId}
              />
            )}
          </div>
          {suggestionNote && (
            <p id={`${amountId}-hint`} className="section__footer">
              {suggestionNote}
            </p>
          )}
        </section>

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

        {shownError && (
          <p className="alert" role="alert">
            {shownError}
          </p>
        )}

        <div className="review-card__actions">
          <button type="submit" className="button button--primary" disabled={busy}>
            Confirmar
          </button>
          <button
            type="button"
            className={`button button--link${duplicate ? ' button--destructive' : ''}`}
            disabled={busy}
            onClick={onDiscard}
          >
            {duplicate ? 'Es duplicado, descartar' : 'Descartar'}
          </button>
        </div>
      </form>
    </div>
  )
}
