import { useEffect, useImperativeHandle, useState, type FormEvent, type Ref } from 'react'
import { CategoryRow } from '../../components/CategoryPicker'
import { formatShortDate } from '../../lib/dates'
import { centsToInput, formatCents, parseAmountToCents } from '../../lib/money'
import { SelectRow } from '../../components/FormRows'
import { ListRow } from '../../components/ListRow'
import type { WalletCard } from '../../data/shortcuts'
import { reviewFields, type ReviewFields } from './confirmAll'
import { sourcesText } from './sources'
import { needsSpread, suggestionText } from './debtLink'
import type { PaymentSuggestion } from '../people/debts'
import { RememberSenderRow } from '../people/RememberSenderRow'
import type { SenderMemory } from '../people/senderMemory'
import { IncomeBudgetFields } from '../transactions/IncomeBudgetFields'
import { budgetMonthFromDb } from '../transactions/budgetMonth'
import { leftoverFromDb, planLeftover } from '../transactions/refundLeftover'
import { splitRowsFromDb, type SplitRow } from '../transactions/refundSplits'
import {
  TRANSACTION_TYPE_LABELS,
  type Account,
  type Category,
  type ReviewTransaction,
  type Transaction,
} from '../../lib/types'

/** Lets a swipe confirm with the card's current values (same checks as the button). */
export interface ReviewCardHandle {
  /** False when something is missing (the card shows what); else the save's outcome. */
  confirm: () => boolean | Promise<boolean>
}

/** What the card shows when "Es un pago de una persona" opens from it. */
export interface PaymentStart {
  amountCents: number
  accountId: string
  budgetMonth: string | null
}

export interface ReviewCardProps {
  ref?: Ref<ReviewCardHandle>
  transaction: ReviewTransaction
  account?: Account
  toAccount?: Account
  /** Choices for "Cuenta" when the movement arrived without one. */
  accounts?: Account[]
  /**
   * The Wallet card of a movement that arrived without account, and the mapping
   * it already has: the account chosen here is offered to be remembered.
   */
  walletCard?: { name: string; mapping?: WalletCard }
  categories: Category[]
  /** Categories of the latest transactions, newest first: the picker's recents. */
  recentCategoryIds?: (string | null)[]
  /** Manual transaction this import may duplicate. */
  duplicate?: Transaction
  /** Card payment without amount: suggested amount and where it comes from. */
  suggestedCents?: number | null
  suggestionNote?: string
  /** "¿Es el pago de…?": an open debt this movement seems to pay. */
  debtSuggestion?: PaymentSuggestion | null
  /** "Recordar esta cuenta para {persona}", when there is something to remember. */
  senderMemory?: SenderMemory | null
  /** "Sí, ligar": confirms as that payment; gets the card's budget month and the switch. */
  onLink?: (budgetMonth: string | null, rememberSender: boolean) => void
  /** Opens "Es un pago de una persona"; missing when nobody owes you (or it is no income). */
  onOpenPayment?: (start: PaymentStart) => void
  /** "No": hides the suggestion. */
  onDismissSuggestion?: () => void
  busy?: boolean
  error?: string | null
  onConfirm: (input: ReviewFields) => void | Promise<boolean>
  onDiscard: () => void
  /**
   * Told what the card would confirm with right now (null when something is
   * missing), whenever that changes: "Confirmar todos" uses it. Keep it stable.
   */
  onReadyChange?: (id: string, fields: ReviewFields | null) => void
}

export function ReviewCard({
  ref,
  transaction: t,
  account,
  toAccount,
  accounts = [],
  walletCard,
  categories,
  recentCategoryIds = [],
  duplicate,
  suggestedCents,
  suggestionNote,
  debtSuggestion,
  senderMemory,
  onLink,
  onOpenPayment,
  onDismissSuggestion,
  busy = false,
  error,
  onConfirm,
  onDiscard,
  onReadyChange,
}: ReviewCardProps) {
  // null = not edited: show the imported amount or, for card payments, the suggestion.
  const [editedAmount, setEditedAmount] = useState<string | null>(null)
  const [categoryId, setCategoryId] = useState<string>(t.category_id ?? '')
  const [budgetMonth, setBudgetMonth] = useState<string | null>(budgetMonthFromDb(t.budget_month))
  const [splitRows, setSplitRows] = useState<SplitRow[]>(splitRowsFromDb(t.refund_splits))
  const [leftover, setLeftover] = useState(() => leftoverFromDb(t, categories))
  const [validationError, setValidationError] = useState<string | null>(null)
  // Only used when the movement arrived without account.
  const [accountId, setAccountId] = useState('')
  const needsAccount = !t.account_id
  const chosenAccount = needsAccount ? accounts.find((a) => a.id === accountId) : account
  // A new card is remembered unless refused; a mapped one changes only if asked.
  // The answer is for one account: choosing another asks again.
  const [cardChoice, setCardChoice] = useState<{ accountId: string; remember: boolean } | null>(null)
  const mapping = walletCard?.mapping
  const offersCard =
    needsAccount && Boolean(walletCard) && Boolean(chosenAccount) && mapping?.account_id !== accountId
  const remembersCard =
    offersCard && (cardChoice?.accountId === accountId ? cardChoice.remember : !mapping)
  const rememberCard =
    remembersCard && walletCard
      ? {
          card_name: walletCard.name,
          account_id: accountId,
          ...(mapping ? { replace: { id: mapping.id, account_id: mapping.account_id } } : {}),
        }
      : undefined
  // null = untouched: the switch follows its default.
  const [rememberChoice, setRememberChoice] = useState<boolean | null>(null)
  const remember = senderMemory ? (rememberChoice ?? senderMemory.defaultOn) : false

  const isTransfer = t.type === 'transfer'
  const category = categories.find((c) => c.id === categoryId)
  const isRefund = t.type === 'income' && Boolean(category?.is_refund)
  const initialCents = t.amount_cents ?? suggestedCents ?? null
  const amount = editedAmount ?? (initialCents ? centsToInput(initialCents) : '')
  const categoryOptions = categories
    .filter((c) => c.kind === t.type)
    .filter((c) => !c.archived || c.id === categoryId)
  const title = t.description || t.merchant || TRANSACTION_TYPE_LABELS[t.type]
  const where = isTransfer
    ? `${account?.name ?? '?'} → ${toAccount?.name ?? '?'}`
    : (chosenAccount?.name ?? (needsAccount ? 'Sin cuenta' : '?'))
  const arrivedBy = sourcesText(t)
  const sign = t.type === 'expense' ? '−' : t.type === 'income' ? '+' : ''
  const amountId = `review-amount-${t.id}`

  function fail(message: string): false {
    setValidationError(message)
    return false
  }

  const current = reviewFields(
    t,
    { amount, categoryId, budgetMonth, splitRows, leftover, accountId, rememberCard },
    category,
    categories,
  )
  // A string, so the report below runs only when the values really change.
  const readyKey = JSON.stringify('fields' in current ? current.fields : null)

  useEffect(() => {
    onReadyChange?.(t.id, JSON.parse(readyKey) as ReviewFields | null)
  }, [onReadyChange, t.id, readyKey])

  function confirm(): boolean | Promise<boolean> {
    if ('error' in current) return fail(current.error)
    setValidationError(null)
    const saved = onConfirm(current.fields)
    return saved ?? true
  }

  useImperativeHandle(ref, () => ({ confirm }))

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void confirm()
  }

  function openPayment() {
    const amountCents = parseAmountToCents(amount)
    if (!amountCents) return fail('Escribe un monto mayor a cero.')
    setValidationError(null)
    onOpenPayment?.({ amountCents, accountId, budgetMonth })
  }

  const shownError = validationError ?? error

  return (
    <div className="review-card">
      <form className="review-card__form" onSubmit={handleSubmit} noValidate>
        <div className="review-card__header">
          <div className="review-card__text">
            <span className="review-card__title">{title}</span>
            <span className="review-card__subtitle">
              {where} · {formatShortDate(t.occurred_on)}
            </span>
            {arrivedBy && (
              <span className="review-card__sources" aria-label={`Llegó por: ${arrivedBy}`}>
                {arrivedBy}
              </span>
            )}
          </div>
          {t.amount_cents !== null && (
            <span className={`review-card__amount review-card__amount--${t.type}`}>
              {sign}
              {formatCents(t.amount_cents)}
            </span>
          )}
        </div>

        {debtSuggestion && (
          <DebtSuggestion
            suggestion={debtSuggestion}
            memory={senderMemory ?? null}
            remember={remember}
            onRememberChange={setRememberChoice}
            busy={busy}
            onLink={() => onLink?.(budgetMonth, remember)}
            onOpen={onOpenPayment && openPayment}
            onDismiss={() => onDismissSuggestion?.()}
          />
        )}

        {onOpenPayment && !debtSuggestion && (
          <div className="group">
            <ListRow
              title="Es un pago de una persona"
              subtitle="Lígalo a lo que te debe"
              chevron
              onClick={openPayment}
            />
          </div>
        )}

        {duplicate && (
          <p className="review-card__warning" role="note">
            Posible duplicado de:{' '}
            {duplicate.description || duplicate.merchant || 'otro movimiento'} ·{' '}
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
            {needsAccount && (
              <SelectRow
                label="Cuenta"
                value={accountId}
                onChange={setAccountId}
                placeholder="Elige una cuenta"
                options={accounts
                  .filter((a) => !a.archived)
                  .map((a) => ({ value: a.id, label: a.name }))}
              />
            )}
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
          {offersCard && chosenAccount && (
            <CardMemory
              accountName={chosenAccount.name}
              mappedName={
                mapping && (accounts.find((a) => a.id === mapping.account_id)?.name ?? 'otra cuenta')
              }
              remember={remembersCard}
              busy={busy}
              onChange={(remember) => setCardChoice({ accountId, remember })}
            />
          )}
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
            leftover={leftover}
            leftoverPlan={planLeftover(leftover, {
              isRefund,
              amountCents: parseAmountToCents(amount),
              splitRows,
              date: t.occurred_on,
              categories,
            })}
            onLeftoverChange={setLeftover}
            recentCategoryIds={recentCategoryIds}
          />
        )}

        {shownError && (
          <p className="alert" role="alert">
            {shownError}
          </p>
        )}

        <div className="review-card__actions">
          <button
            type="button"
            className={`button review-card__discard${duplicate ? ' button--destructive' : ''}`}
            aria-label={duplicate ? 'Es duplicado, descartar' : undefined}
            disabled={busy}
            onClick={onDiscard}
          >
            Descartar
          </button>
          <button
            type="submit"
            className="button button--primary review-card__confirm"
            disabled={busy}
          >
            Confirmar
          </button>
        </div>
      </form>
    </div>
  )
}

/** The discreet line under "Cuenta" about remembering the Wallet card. */
function CardMemory({
  accountName,
  mappedName,
  remember,
  busy,
  onChange,
}: {
  accountName: string
  /** The account the card is mapped to now, when it already has one. */
  mappedName?: string
  remember: boolean
  busy: boolean
  onChange: (remember: boolean) => void
}) {
  let text: string
  let action: string
  if (mappedName) {
    text = remember
      ? `Esta tarjeta pasará de ${mappedName} a ${accountName}.`
      : `Esta tarjeta está asignada a ${mappedName} y así se queda.`
    action = remember ? `Dejar en ${mappedName}` : `Cambiar a ${accountName}`
  } else {
    text = remember
      ? `Se recordará esta tarjeta para ${accountName}.`
      : 'No se recordará esta tarjeta.'
    action = remember ? 'No recordar' : 'Recordar'
  }
  return (
    <div className="section__footer review-card__remember">
      <span role="status">{text}</span>
      <button
        type="button"
        className="button button--link"
        disabled={busy}
        onClick={() => onChange(!remember)}
      >
        {action}
      </button>
    </div>
  )
}

function DebtSuggestion({
  suggestion,
  memory,
  remember,
  onRememberChange,
  busy,
  onLink,
  onOpen,
  onDismiss,
}: {
  suggestion: PaymentSuggestion
  memory: SenderMemory | null
  remember: boolean
  onRememberChange: (remember: boolean) => void
  busy: boolean
  onLink: () => void
  onOpen?: () => void
  onDismiss: () => void
}) {
  const { title, detail } = suggestionText(suggestion)
  // What is left over needs a category: it goes through the spread.
  const spread = needsSpread(suggestion)
  return (
    <div className="review-card__suggestion" role="group" aria-label={title}>
      <div className="review-card__suggestion-main">
        <div className="review-card__suggestion-text">
          <span className="review-card__suggestion-title">{title}</span>
          <span className="review-card__suggestion-detail">{detail}</span>
        </div>
        <button
          type="button"
          className="button button--primary review-card__link"
          disabled={busy}
          onClick={spread ? onOpen : onLink}
        >
          {spread ? 'Sí, ver reparto' : 'Sí, ligar'}
        </button>
      </div>
      {memory && !spread && (
        <div className="group">
          <RememberSenderRow
            memory={memory}
            checked={remember}
            disabled={busy}
            onChange={onRememberChange}
          />
        </div>
      )}
      <div className="review-card__suggestion-actions">
        {!spread && suggestion.kind === 'owed' && onOpen && (
          <button type="button" className="button button--link" disabled={busy} onClick={onOpen}>
            Ajustar reparto
          </button>
        )}
        <button type="button" className="button button--link" disabled={busy} onClick={onDismiss}>
          No
        </button>
      </div>
    </div>
  )
}
