import { useEffect, useEffectEvent, useRef, useState, type FocusEvent, type FormEvent } from 'react'
import { CategoryRow } from '../../components/CategoryPicker'
import { DateRow, SelectRow, TextRow } from '../../components/FormRows'
import { SegmentedControl } from '../../components/SegmentedControl'
import { formatDayHeading } from '../../lib/dates'
import { centsToInput, parseAmountToCents } from '../../lib/money'
import { AmountReadout } from './AmountReadout'
import { keyFromKeyboard, pressKey, type PadKey } from './keypad'
import { NumberPad } from './NumberPad'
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
  /** Categories of the latest transactions, newest first: the picker's recents. */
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
  const [validationError, setValidationError] = useState<string | null>(null)
  // Bumped to shake the amount (a refused key, or saving without an amount).
  const [shake, setShake] = useState(0)
  // While Descripción or Nota is focused the system keyboard takes over.
  const [typingText, setTypingText] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  function press(key: PadKey) {
    const next = pressKey(amount, key)
    if (!next.valid) return setShake((n) => n + 1)
    setAmount(next.value)
    if (validationError) setValidationError(null)
  }

  // A physical keyboard types the amount too (desktop), unless a text field
  // has the focus or another sheet (the category picker) is on top.
  const onPhysicalKey = useEffectEvent((key: PadKey) => press(key))
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement
      if (target.closest('input, textarea, select, [contenteditable="true"]')) return
      // Only while this form's sheet is the one on top.
      const dialogs = document.querySelectorAll('[role="dialog"]')
      const top = dialogs[dialogs.length - 1]
      if (top && !top.contains(formRef.current)) return
      const key = keyFromKeyboard(e.key)
      if (!key) return
      e.preventDefault()
      onPhysicalKey(key)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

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
    if (!cents || cents <= 0) {
      setShake((n) => n + 1)
      return setValidationError('Escribe un monto mayor a cero.')
    }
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
        Primero crea una cuenta en Más → Cuentas para poder registrar movimientos.
      </p>
    )
  }

  const shownError = validationError ?? error
  const accountChoices = accountOptions.map((a) => ({ value: a.id, label: a.name }))

  const isTextField = (e: FocusEvent) =>
    e.target instanceof HTMLInputElement && e.target.type === 'text'

  return (
    <form
      ref={formRef}
      className={`quick-entry${typingText ? ' quick-entry--typing' : ''}`}
      onSubmit={handleSubmit}
      onFocus={(e) => isTextField(e) && setTypingText(true)}
      onBlur={(e) => isTextField(e) && setTypingText(false)}
      noValidate
    >
      {/* Always in view: the type and the amount. */}
      <div className="quick-entry__top">
        <SegmentedControl
          radio
          label="Tipo de movimiento"
          options={TYPES.map((t) => ({ value: t, label: TRANSACTION_TYPE_LABELS[t] }))}
          value={type}
          onChange={changeType}
        />
        <AmountReadout value={amount} shake={shake} />
      </div>

      <div className="quick-entry__scroll">
        <div className="group">
          {type !== 'transfer' && (
            <CategoryRow
              options={categoryOptions}
              recentIds={recentCategoryIds}
              value={categoryId}
              onChange={setCategoryId}
            />
          )}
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

      <div className="quick-entry__bottom">
        {shownError && (
          <p className="alert" role="alert">
            {shownError}
          </p>
        )}
        {!typingText && <NumberPad onKey={press} />}
        <button className="button button--primary" type="submit" disabled={submitting || deleting}>
          {submitting ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  )
}

/** "Hoy", "Ayer", "Jueves 10 dic"; with the year when it is not this one. */
function dateText(date: string, today: string): string {
  const text = formatDayHeading(date, today)
  return date.slice(0, 4) === today.slice(0, 4) ? text : `${text} ${date.slice(0, 4)}`
}
