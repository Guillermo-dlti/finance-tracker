import { useState, type FormEvent } from 'react'
import { ChipGroup } from '../../components/ChipGroup'
import { DateRow, SelectRow, TextRow } from '../../components/FormRows'
import { SegmentedControl } from '../../components/SegmentedControl'
import { formatDayHeading } from '../../lib/dates'
import { centsToInput, parseAmountToCents } from '../../lib/money'
import { AmountInput } from './AmountInput'
import { allCategories, quickCategories } from './categoryChips'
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
  /** Categories of the latest transactions; the most used become the quick chips. */
  recentCategoryIds?: (string | null)[]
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
  recentCategoryIds = [],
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
  const [showAllCategories, setShowAllCategories] = useState(false)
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
  const accountChoices = accountOptions.map((a) => ({ value: a.id, label: a.name }))
  const quick = quickCategories(categoryOptions, recentCategoryIds, categoryId)
  const chips = showAllCategories ? allCategories(categoryOptions, quick.shown) : quick.shown

  return (
    <form className="form quick-entry" onSubmit={handleSubmit} noValidate>
      <SegmentedControl
        radio
        label="Tipo de movimiento"
        options={TYPES.map((t) => ({ value: t, label: TRANSACTION_TYPE_LABELS[t] }))}
        value={type}
        onChange={changeType}
      />

      <AmountInput value={amount} onChange={setAmount} autoFocus={!initial} />

      {type !== 'transfer' && (
        <section className="section">
          <div className="section__header">
            <h3 className="section__title">Categoría</h3>
          </div>
          <ChipGroup
            radio
            large
            label="Categoría"
            options={chips.map((c) => ({ value: c.id, label: c.name }))}
            value={categoryId}
            onChange={setCategoryId}
            after={
              (quick.hasMore || showAllCategories) && (
                <button
                  type="button"
                  className="filter-chip filter-chip--large filter-chip--more"
                  aria-expanded={showAllCategories}
                  onClick={() => setShowAllCategories((v) => !v)}
                >
                  {showAllCategories ? 'Ver menos' : 'Ver todas'}
                </button>
              )
            }
          />
        </section>
      )}

      <div className="group">
        {type === 'transfer' ? (
          <>
            <SelectRow
              label="Desde"
              value={accountId}
              onChange={setSelectedAccountId}
              options={accountChoices}
            />
            <SelectRow
              label="Hacia"
              value={toAccountId}
              onChange={setToAccountId}
              placeholder="Elige una cuenta"
              options={toAccountOptions.map((a) => ({ value: a.id, label: a.name }))}
            />
          </>
        ) : (
          <SelectRow
            label="Cuenta"
            value={accountId}
            onChange={setSelectedAccountId}
            options={accountChoices}
          />
        )}
        <DateRow
          label="Fecha"
          value={occurredOn}
          text={occurredOn ? dateText(occurredOn, today) : 'Elige'}
          onChange={setOccurredOn}
        />
        <TextRow label="Descripción" value={description} onChange={setDescription} maxLength={200} />
        <TextRow label="Nota" value={note} onChange={setNote} maxLength={1000} />
      </div>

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

      {shownError && (
        <p className="alert" role="alert">
          {shownError}
        </p>
      )}

      <div className="quick-entry__actions">
        <button className="button button--primary" type="submit" disabled={submitting || deleting}>
          {submitting ? 'Guardando…' : 'Guardar'}
        </button>

        {onDelete && (
          <button
            className="button button--link button--destructive"
            type="button"
            disabled={submitting || deleting}
            onClick={onDelete}
          >
            {deleting ? 'Borrando…' : 'Borrar movimiento'}
          </button>
        )}
      </div>
    </form>
  )
}

/** "Hoy", "Ayer", "Jueves 10 dic"; with the year when it is not this one. */
function dateText(date: string, today: string): string {
  const text = formatDayHeading(date, today)
  return date.slice(0, 4) === today.slice(0, 4) ? text : `${text} ${date.slice(0, 4)}`
}
