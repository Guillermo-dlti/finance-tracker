import { useState, type CSSProperties, type FormEvent } from 'react'
import { centsToInput, parseAmountToCents } from '../../lib/money'
import { IncomeBudgetFields } from './IncomeBudgetFields'
import { budgetMonthFromDb, resolveBudgetMonth } from './budgetMonth'
import { splitRowsFromDb, splitsToDb, type SplitRow } from './refundSplits'
import {
  TRANSACTION_TYPE_LABELS,
  type Account,
  type Category,
  type Transaction,
  type TransactionInput,
  type TransactionType,
} from '../../lib/types'

export interface TransactionFormProps {
  accounts: Account[]
  categories: Category[]
  /** Last used account; falls back to the first active account. */
  defaultAccountId: string | null
  today: string
  initial?: Transaction
  submitting?: boolean
  deleting?: boolean
  error?: string | null
  onSubmit: (input: TransactionInput) => void
  onDelete?: () => void
}

const TYPES: TransactionType[] = ['expense', 'income', 'transfer']

export function TransactionForm({
  accounts,
  categories,
  defaultAccountId,
  today,
  initial,
  submitting = false,
  deleting = false,
  error,
  onSubmit,
  onDelete,
}: TransactionFormProps) {
  const [type, setType] = useState<TransactionType>(initial?.type ?? 'expense')
  const [amount, setAmount] = useState(initial ? centsToInput(initial.amount_cents) : '')
  const [categoryId, setCategoryId] = useState<string | null>(initial?.category_id ?? null)
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    initial?.account_id ?? null,
  )
  const [toAccountId, setToAccountId] = useState<string>(initial?.to_account_id ?? '')
  const [occurredOn, setOccurredOn] = useState(initial?.occurred_on ?? today)
  const [description, setDescription] = useState(initial?.description ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  // Incomes: chosen budget month ("YYYY-MM", null = automatic) and, for
  // refunds, how the refund is split across expense categories.
  const [budgetMonth, setBudgetMonth] = useState<string | null>(
    budgetMonthFromDb(initial?.budget_month),
  )
  const [splitRows, setSplitRows] = useState<SplitRow[]>(splitRowsFromDb(initial?.refund_splits))
  const [showDetails, setShowDetails] = useState(
    Boolean(initial?.description || initial?.note || (initial && initial.occurred_on !== today)),
  )
  const [validationError, setValidationError] = useState<string | null>(null)

  // Archived accounts / categories are only listed if already selected (editing).
  const keep = (id: string | null | undefined) => (x: { id: string; archived: boolean }) =>
    !x.archived || x.id === id

  const activeAccounts = accounts.filter((a) => !a.archived)
  const resolvedDefault =
    activeAccounts.find((a) => a.id === defaultAccountId)?.id ?? activeAccounts[0]?.id ?? ''
  const accountId = selectedAccountId ?? resolvedDefault

  const accountOptions = accounts.filter(keep(accountId))
  const toAccountOptions = accounts.filter(keep(toAccountId)).filter((a) => a.id !== accountId)
  const categoryOptions =
    type === 'transfer'
      ? []
      : categories.filter((c) => c.kind === type).filter(keep(categoryId))
  const isRefund =
    type === 'income' && Boolean(categories.find((c) => c.id === categoryId)?.is_refund)

  function changeType(next: TransactionType) {
    setType(next)
    setValidationError(null)
    if (next === 'transfer' || categories.find((c) => c.id === categoryId)?.kind !== next) {
      setCategoryId(null)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cents = parseAmountToCents(amount)
    if (!cents || cents <= 0) return setValidationError('Escribe un monto mayor a cero.')
    if (!accountId) return setValidationError('Elige una cuenta.')
    if (type === 'transfer') {
      if (!toAccountId) return setValidationError('Elige la cuenta destino.')
      if (toAccountId === accountId) {
        return setValidationError('La cuenta destino debe ser distinta.')
      }
    } else if (!categoryId) {
      return setValidationError('Elige una categoría.')
    }
    if (!occurredOn) return setValidationError('Elige una fecha.')
    const split = isRefund ? splitsToDb(splitRows, cents) : { splits: [] }
    if ('error' in split) return setValidationError(split.error)

    setValidationError(null)
    onSubmit({
      type,
      amount_cents: cents,
      occurred_on: occurredOn,
      account_id: accountId,
      to_account_id: type === 'transfer' ? toAccountId : null,
      category_id: type === 'transfer' ? null : categoryId,
      description: description.trim() || null,
      note: note.trim() || null,
      budget_month: type === 'income' ? resolveBudgetMonth(occurredOn, isRefund, budgetMonth) : null,
      refund_splits: split.splits,
    })
  }

  if (activeAccounts.length === 0 && !initial) {
    return (
      <p className="muted">
        Primero crea una cuenta en Ajustes → Cuentas para poder registrar movimientos.
      </p>
    )
  }

  const shownError = validationError ?? error

  return (
    <form className="form" onSubmit={handleSubmit} noValidate>
      <div className="segmented" role="group" aria-label="Tipo de movimiento">
        {TYPES.map((t) => (
          <button
            key={t}
            type="button"
            className={`segmented__item${type === t ? ' segmented__item--active' : ''}`}
            aria-pressed={type === t}
            onClick={() => changeType(t)}
          >
            {TRANSACTION_TYPE_LABELS[t]}
          </button>
        ))}
      </div>

      <label className="amount-field">
        <span className="visually-hidden">Monto</span>
        <span className="amount-field__currency" aria-hidden="true">
          $
        </span>
        <input
          className="amount-field__input"
          type="text"
          inputMode="decimal"
          placeholder="0.00"
          autoComplete="off"
          autoFocus={!initial}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </label>

      {type === 'transfer' ? (
        <>
          <label className="field">
            <span className="field__label">Desde</span>
            <select
              className="field__input"
              value={accountId}
              onChange={(e) => setSelectedAccountId(e.target.value)}
            >
              {accountOptions.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">Hacia</span>
            <select
              className="field__input"
              value={toAccountId}
              onChange={(e) => setToAccountId(e.target.value)}
            >
              <option value="">Elige una cuenta</option>
              {toAccountOptions.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        </>
      ) : (
        <>
          <fieldset className="category-grid">
            <legend className="field__label">Categoría</legend>
            {categoryOptions.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`category-chip${categoryId === c.id ? ' category-chip--active' : ''}`}
                style={{ '--chip-color': c.color } as CSSProperties}
                aria-pressed={categoryId === c.id}
                onClick={() => setCategoryId(c.id)}
              >
                <span className="category-chip__icon" aria-hidden="true">
                  {c.icon}
                </span>
                <span className="category-chip__name">{c.name}</span>
              </button>
            ))}
          </fieldset>
          <label className="field">
            <span className="field__label">Cuenta</span>
            <select
              className="field__input"
              value={accountId}
              onChange={(e) => setSelectedAccountId(e.target.value)}
            >
              {accountOptions.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          {type === 'income' && categoryId && (
            <IncomeBudgetFields
              idPrefix="tx"
              date={occurredOn || today}
              isRefund={isRefund}
              budgetMonth={budgetMonth}
              onBudgetMonthChange={setBudgetMonth}
              categories={categories}
              refundCents={parseAmountToCents(amount)}
              splits={splitRows}
              onSplitsChange={setSplitRows}
            />
          )}
        </>
      )}

      {showDetails ? (
        <>
          <label className="field">
            <span className="field__label">Fecha</span>
            <input
              className="field__input"
              type="date"
              value={occurredOn}
              onChange={(e) => setOccurredOn(e.target.value)}
            />
          </label>
          <label className="field">
            <span className="field__label">Descripción o comercio</span>
            <input
              className="field__input"
              type="text"
              maxLength={200}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <label className="field">
            <span className="field__label">Nota</span>
            <textarea
              className="field__input field__input--textarea"
              maxLength={1000}
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
        </>
      ) : (
        <button
          type="button"
          className="button button--link"
          onClick={() => setShowDetails(true)}
        >
          Más detalles (fecha, descripción, nota)
        </button>
      )}

      {shownError && (
        <p className="alert" role="alert">
          {shownError}
        </p>
      )}

      <button className="button button--primary" type="submit" disabled={submitting || deleting}>
        {submitting ? 'Guardando…' : 'Guardar'}
      </button>

      {onDelete && (
        <button
          className="button button--danger"
          type="button"
          disabled={submitting || deleting}
          onClick={onDelete}
        >
          {deleting ? 'Borrando…' : 'Borrar movimiento'}
        </button>
      )}
    </form>
  )
}
