import { useEffect, useEffectEvent, useMemo, useRef, useState, type FormEvent } from 'react'
import { CategoryRow } from '../../components/CategoryPicker'
import { DateRow, SelectRow, TextRow } from '../../components/FormRows'
import { HoldButton } from '../../components/HoldButton'
import { SegmentedControl } from '../../components/SegmentedControl'
import type { PaymentInput, ShareInput, TransactionDebts } from '../../data/people'
import { formatDayHeading } from '../../lib/dates'
import { centsToInput, parseAmountToCents } from '../../lib/money'
import { PaymentFields } from '../people/PaymentFields'
import { PersonPaymentFields } from '../people/PersonPaymentFields'
import {
  debtsOwedBy,
  editsFor,
  newPaymentDraft,
  planPersonPayment,
  surplusFromDb,
  type PersonPaymentDraft,
} from '../people/personPayment'
import { ShareFields } from '../people/ShareFields'
import { senderMemory } from '../people/senderMemory'
import {
  candidateDebts,
  paymentChoiceFromDb,
  paymentPlan,
  paymentsToDb,
  shareRowsFromDb,
  sharesToDb,
  type FormPrefill,
  type PaymentChoice,
  type ShareRow,
} from '../people/debtEntry'
import {
  categoryFitsClass,
  debtSplits,
  paymentCategoryId,
  paymentOptions,
  removeSplits,
  type PaymentKind,
} from '../people/debts'
import { AmountReadout } from './AmountReadout'
import { keyFromKeyboard, pressKey, type PadKey } from './keypad'
import { NumberPad } from './NumberPad'
import { useAmountPad } from './useAmountPad'
import { IncomeBudgetFields } from './IncomeBudgetFields'
import { budgetMonthFromDb, resolveBudgetMonth } from './budgetMonth'
import { leftoverFromDb, planLeftover } from './refundLeftover'
import { splitRowsFromDb, splitsToDb, type SplitRow } from './refundSplits'
import {
  TRANSACTION_TYPE_LABELS,
  type Account,
  type Category,
  type DebtBalance,
  type IncomePart,
  type Person,
  type PersonSender,
  type RefundSplit,
  type Transaction,
  type TransactionInput,
  type TransactionType,
} from '../../lib/types'

/**
 * Debts that change with the movement. Undefined means "leave as they are"
 * (the movement never had any): only then the plain save is enough.
 */
export interface DebtChanges {
  /** Who owes part of the expense; replaces what was there. */
  shares?: ShareInput[]
  /** The debts the movement pays; replaces what was there. */
  payments?: PaymentInput[]
  /**
   * Parts of the income that count in another category (of a payment, or what is
   * left of a refund); replaces what was there.
   */
  incomeParts?: IncomePart[]
  /** Remember the movement's sender for the person it pays. */
  rememberSender?: boolean
}

export interface TransactionFormProps {
  accounts: Account[]
  categories: Category[]
  /** Last used account; falls back to the first active account. */
  defaultAccountId: string | null
  /** Categories of the latest transactions, newest first: the picker's recents. */
  recentCategoryIds?: (string | null)[]
  today: string
  initial?: Transaction
  /** People to choose for shares and payments. */
  people?: Person[]
  /** Debts with something pending, of every person. */
  openDebts?: DebtBalance[]
  /** Shares and payments of `initial`. */
  initialDebts?: TransactionDebts
  /** Remembered senders, for "Recordar esta cuenta". */
  senders?: PersonSender[]
  /** Confirmed movements of the sender of `initial` that pay no debt (others than it). */
  senderOtherMovements?: number
  /** A new movement opened from a person ("Le presté", "Te pagó"). */
  prefill?: FormPrefill
  submitting?: boolean
  deleting?: boolean
  error?: string | null
  onSubmit: (input: TransactionInput, debts: DebtChanges) => void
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
  people = [],
  openDebts = [],
  initialDebts,
  senders = [],
  senderOtherMovements,
  prefill,
  submitting = false,
  deleting = false,
  error,
  onSubmit,
  onDelete,
}: TransactionFormProps) {
  const [type, setType] = useState<TransactionType>(initial?.type ?? prefill?.type ?? 'expense')
  const [amount, setAmount] = useState(initial ? centsToInput(initial.amount_cents) : '')
  const [categoryId, setCategoryId] = useState<string | null>(
    initial?.category_id ?? prefill?.categoryId ?? null,
  )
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

  // Debts: who owes part of an expense, and which debts the movement pays.
  const ownPayments = initialDebts?.payments ?? []
  const ownPaidDebts = initialDebts?.paidDebts ?? []
  const hadShares = (initialDebts?.shares.length ?? 0) > 0
  const hadPayments = ownPayments.length > 0
  const candidates = useMemo(
    () => candidateDebts(openDebts, initialDebts?.paidDebts ?? [], initialDebts?.payments ?? []),
    [openDebts, initialDebts],
  )
  // Editing keeps the saved shares; "Ligar un cargo" adds its person's row after them.
  const [shareRows, setShareRows] = useState<ShareRow[]>(() =>
    initialDebts
      ? [...shareRowsFromDb(initialDebts.shares), ...(prefill?.shares ?? [])]
      : (prefill?.shares ?? []),
  )
  const [initialChoice] = useState<PaymentChoice | null>(() =>
    initialDebts ? paymentChoiceFromDb(ownPaidDebts, ownPayments) : (prefill?.payment ?? null),
  )
  // What you pay someone (expenses)…
  const [paymentChoice, setPaymentChoice] = useState<PaymentChoice | null>(
    initialChoice?.kind === 'owed' ? null : initialChoice,
  )
  // The "Recordar esta cuenta" switch, once touched, for that person.
  const [rememberChoice, setRememberChoice] = useState<{ personId: string; on: boolean } | null>(
    null,
  )
  // The refund split typed by hand; what payments bring is added on save.
  const [splitRows, setSplitRows] = useState<SplitRow[]>(() => {
    const saved = initial?.refund_splits ?? []
    const fromPayments = debtSplits(
      ownPayments.map((p) => ({ debtId: p.debt_id, amountCents: p.amount_cents })),
      ownPaidDebts,
    )
    return splitRowsFromDb(removeSplits(saved, fromPayments))
  })

  // Where what the split leaves of a refund goes.
  const [leftover, setLeftover] = useState(() => leftoverFromDb(initial, categories))

  // …and what someone pays you (incomes): a saved one opens as it was spread.
  const [personPayment, setPersonPayment] = useState<PersonPaymentDraft | null>(() => {
    if (initialChoice?.kind !== 'owed') return null
    const draft = newPaymentDraft(initialChoice.personId)
    if (!initial) return draft
    const surplus = surplusFromDb(initial, ownPayments, categories)
    return {
      ...draft,
      edits: editsFor(
        initial.amount_cents,
        debtsOwedBy(candidates, draft.personId),
        ownPayments.map((p) => ({ debtId: p.debt_id, amountCents: p.amount_cents })),
      ),
      surplusCategoryId: surplus?.categoryId ?? undefined,
      surplusMonth: surplus?.budgetMonth ?? null,
      refundMonth: budgetMonth,
      splitRows,
    }
  })

  const [validationError, setValidationError] = useState<string | null>(null)
  // Bumped to shake the amount (a refused key, or saving without an amount).
  const [shake, setShake] = useState(0)
  // The pad is out for a new movement; an edit starts with every row in view.
  const pad = useAmountPad(!initial)
  const formRef = useRef<HTMLFormElement>(null)

  function press(key: PadKey) {
    const next = pressKey(amount, key)
    if (!next.valid) return setShake((n) => n + 1)
    setAmount(next.value)
    if (validationError) setValidationError(null)
  }

  // A physical keyboard types the amount too (desktop), unless a text field
  // has the focus or another sheet (the category picker) is on top.
  const onPhysicalKey = useEffectEvent((key: PadKey) => {
    if (!pad.open) pad.show()
    press(key)
  })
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

  const cents = parseAmountToCents(amount)
  // A payment from a person decides the category by itself (personPlan).
  const personPlan =
    type === 'income' && personPayment
      ? planPersonPayment(personPayment, {
          amountCents: cents,
          date: occurredOn || today,
          candidates,
          categories,
          refundCategoryId: categoryId,
        })
      : null
  const plan = type === 'expense' ? paymentPlan(paymentChoice, candidates, 'expense', cents) : null
  const payingId = personPlan ? personPayment?.personId : plan ? paymentChoice?.personId : undefined
  // "Recordar esta cuenta": only when an imported movement starts paying a
  // person; changing the payments of one that already paid keeps the choice.
  const payingPerson = hadPayments ? undefined : people.find((p) => p.id === payingId)
  const memory = payingPerson
    ? senderMemory(initial?.merchant, payingPerson, senders, people, senderOtherMovements)
    : null
  const remember = memory
    ? rememberChoice && rememberChoice.personId === payingPerson?.id
      ? rememberChoice.on
      : memory.defaultOn
    : false
  const category = categories.find((c) => c.id === categoryId)
  const isLoan = type === 'expense' && category?.role === 'loans'
  const showShares = type === 'expense' && !plan

  const accountOptions = accounts.filter(keep(accountId))
  const toAccountOptions = accounts.filter(keep(toAccountId)).filter((a) => a.id !== accountId)
  // A payment narrows the categories to its kind; "Cobro / Pago de deuda" only
  // appear for payments (or when already chosen).
  const categoryOptions =
    type === 'transfer'
      ? []
      : categories
          .filter((c) => c.kind === type)
          .filter(keep(categoryId))
          .filter((c) =>
            plan
              ? categoryFitsClass(planClass(plan.option.kind), c)
              : c.role !== 'debt_settlement' || c.id === categoryId,
          )
  const isRefund = type === 'income' && Boolean(category?.is_refund)
  const leftoverPlan = planLeftover(leftover, {
    isRefund,
    amountCents: cents,
    splitRows,
    date: occurredOn || today,
    categories,
  })

  function changeType(next: TransactionType) {
    setType(next)
    setValidationError(null)
    if (next !== type) {
      setPaymentChoice(null)
      setPersonPayment(null)
    }
    if (next === 'transfer' || categories.find((c) => c.id === categoryId)?.kind !== next) {
      setCategoryId(null)
    }
  }

  function choosePayment(choice: PaymentChoice | null) {
    setPaymentChoice(choice)
    setValidationError(null)
    if (!choice) return
    const cls = planClass(choice.kind)
    if (categoryFitsClass(cls, category)) return
    const option = paymentOptions(candidates, choice.personId, 'expense').find(
      (o) => o.kind === choice.kind,
    )
    setCategoryId(paymentCategoryId(cls, option?.debts ?? [], categories))
  }

  function changePersonPayment(draft: PersonPaymentDraft | null) {
    setPersonPayment(draft)
    setValidationError(null)
    // "Cobro de deuda" is only for payments: without one, choose again.
    if (!draft && category?.role === 'debt_settlement') setCategoryId(null)
  }

  const remembering = {
    senderMemory: memory,
    rememberSender: remember,
    onRememberSenderChange: (on: boolean) =>
      payingPerson && setRememberChoice({ personId: payingPerson.id, on }),
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!cents || cents <= 0) {
      setShake((n) => n + 1)
      pad.show()
      return setValidationError('Escribe un monto mayor a cero.')
    }
    if (!accountId) return setValidationError('Elige una cuenta.')
    if (type === 'transfer') {
      if (!toAccountId) return setValidationError('Elige la cuenta destino.')
      if (toAccountId === accountId) {
        return setValidationError('La cuenta destino debe ser distinta.')
      }
    } else if (!categoryId && !personPlan) {
      return setValidationError('Elige una categoría.')
    }
    if (!occurredOn) return setValidationError('Elige una fecha.')

    const debts: DebtChanges = {}
    if (showShares) {
      const result = sharesToDb(shareRows, cents)
      if ('error' in result) return setValidationError(result.error)
      if (result.shares.length > 0 || hadShares) debts.shares = result.shares
    } else if (hadShares) {
      debts.shares = []
    }
    if (isLoan && !debts.shares?.length) return setValidationError('Elige a quién le prestaste.')

    if (plan) {
      if (plan.allocations.length === 0) return setValidationError('Escribe el monto del pago.')
      if (!categoryFitsClass(planClass(plan.option.kind), category)) {
        return setValidationError('La categoría no corresponde a la deuda que pagas.')
      }
      debts.payments = paymentsToDb(plan)
      if (remember) debts.rememberSender = true
    } else if (personPlan) {
      if ('error' in personPlan.result) return setValidationError(personPlan.result.error)
      debts.payments = paymentsToDb(personPlan.result)
      if (remember) debts.rememberSender = true
    } else if (hadPayments) {
      debts.payments = []
    }

    let budget = {
      category_id: type === 'transfer' ? null : categoryId,
      budget_month: type === 'income' ? resolveBudgetMonth(occurredOn, isRefund, budgetMonth) : null,
      refund_splits: [] as RefundSplit[],
    }
    let parts: IncomePart[] = []
    if (personPlan && 'fields' in personPlan.result) {
      budget = personPlan.result.fields
      parts = personPlan.result.parts
    } else if (isRefund) {
      const split = splitsToDb(splitRows, cents)
      if ('error' in split) return setValidationError(split.error)
      budget.refund_splits = split.splits
      if ('error' in leftoverPlan.result) return setValidationError(leftoverPlan.result.error)
      parts = leftoverPlan.result.parts
    }
    if (parts.length > 0 || (initial?.income_parts?.length ?? 0) > 0) debts.incomeParts = parts

    setValidationError(null)
    onSubmit(
      {
        type,
        amount_cents: cents,
        occurred_on: occurredOn,
        account_id: accountId,
        to_account_id: type === 'transfer' ? toAccountId : null,
        description: description.trim() || null,
        note: note.trim() || null,
        ...budget,
      },
      debts,
    )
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
  const categoriesById = new Map(categories.map((c) => [c.id, c]))

  return (
    <form
      ref={formRef}
      className="quick-entry"
      onSubmit={handleSubmit}
      noValidate
    >
      {/* Always in view: the type and the amount. */}
      <div className="quick-entry__top">
        <SegmentedControl
          label="Tipo de movimiento"
          options={TYPES.map((t) => ({ value: t, label: TRANSACTION_TYPE_LABELS[t] }))}
          value={type}
          onChange={changeType}
        />
        <AmountReadout
          value={amount}
          shake={shake}
          pad={{ open: pad.open, id: pad.padId, onShow: pad.show }}
        />
      </div>

      <div className="quick-entry__scroll" {...pad.rowsProps}>
        <div className="group">
          {type !== 'transfer' && !personPlan && (
            <CategoryRow
              note={plan ? 'por el pago' : undefined}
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

        {showShares && (
          <ShareFields
            people={people}
            totalCents={cents}
            rows={shareRows}
            onChange={setShareRows}
            loan={isLoan}
          />
        )}

        {type === 'expense' && shareRows.length === 0 && (
          <PaymentFields
            people={people}
            candidates={candidates}
            categoriesById={categoriesById}
            choice={paymentChoice}
            plan={plan}
            onChange={choosePayment}
            {...remembering}
          />
        )}

        {type === 'income' && (
          <PersonPaymentFields
            people={people}
            candidates={candidates}
            categories={categories}
            recentCategoryIds={recentCategoryIds}
            date={occurredOn || today}
            draft={personPayment}
            plan={personPlan}
            onChange={changePersonPayment}
            {...remembering}
          />
        )}

        {type === 'income' && categoryId && !personPlan && (
          <IncomeBudgetFields
            idPrefix="tx"
            date={occurredOn || today}
            isRefund={isRefund}
            budgetMonth={budgetMonth}
            onBudgetMonthChange={setBudgetMonth}
            categories={categories}
            refundCents={cents}
            splits={splitRows}
            onSplitsChange={setSplitRows}
            leftover={leftover}
            leftoverPlan={leftoverPlan}
            onLeftoverChange={(next) => {
              setLeftover(next)
              setValidationError(null)
            }}
            recentCategoryIds={recentCategoryIds}
          />
        )}

        {onDelete && (
          <HoldButton
            label="Borrar movimiento"
            busyLabel="Borrando…"
            busy={deleting}
            disabled={submitting}
            onConfirm={onDelete}
          />
        )}
      </div>

      <div className="quick-entry__bottom">
        {shownError && (
          <p className="alert" role="alert">
            {shownError}
          </p>
        )}
        <NumberPad id={pad.padId} open={pad.open} onKey={press} />
        <button className="button button--primary" type="submit" disabled={submitting || deleting}>
          {submitting ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  )
}

/** The class behind a kind of expense payment (what you owe). */
const planClass = (kind: PaymentKind) => (kind === 'i_owe_borrowed' ? kind : 'i_owe_expense')

/** "Hoy", "Ayer", "Jueves 10 dic"; with the year when it is not this one. */
function dateText(date: string, today: string): string {
  const text = formatDayHeading(date, today)
  return date.slice(0, 4) === today.slice(0, 4) ? text : `${text} ${date.slice(0, 4)}`
}
