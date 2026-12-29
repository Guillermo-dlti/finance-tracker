import { useState, type FormEvent } from 'react'
import { SelectRow } from '../../components/FormRows'
import type { SaveWithDebtsInput } from '../../data/people'
import { formatShortDate } from '../../lib/dates'
import { formatCents } from '../../lib/money'
import type {
  Account,
  Category,
  DebtBalance,
  Person,
  PersonSender,
  ReviewTransaction,
} from '../../lib/types'
import { planPersonPayment, type PersonPaymentDraft } from '../people/personPayment'
import { PersonPaymentFields } from '../people/PersonPaymentFields'
import { senderMemory } from '../people/senderMemory'
import { paymentInput } from './debtLink'

/**
 * "Es un pago de una persona": the deposit in review spread over the debts of
 * whoever sent it. Saving confirms the movement with its payments in one write.
 */
export function PersonPaymentForm({
  transaction: t,
  amountCents,
  initialAccountId = '',
  initialDraft,
  accounts,
  categories,
  recentCategoryIds,
  people,
  openDebts,
  senders,
  otherMovements,
  busy,
  error,
  onSubmit,
}: {
  transaction: ReviewTransaction
  /** The amount on the card, edited or not. */
  amountCents: number
  /** The account chosen on the card, when the movement arrived without one. */
  initialAccountId?: string
  initialDraft: PersonPaymentDraft | null
  accounts: Account[]
  categories: Category[]
  recentCategoryIds: (string | null)[]
  people: Person[]
  openDebts: DebtBalance[]
  senders: PersonSender[]
  /** Confirmed movements of the sender that pay no debt; undefined while unknown. */
  otherMovements: number | undefined
  busy: boolean
  error: string | null
  onSubmit: (input: SaveWithDebtsInput) => void
}) {
  const [draft, setDraft] = useState(initialDraft)
  const [accountId, setAccountId] = useState(initialAccountId)
  const [validationError, setValidationError] = useState<string | null>(null)
  // The "Recordar esta cuenta" switch, once touched, for that person.
  const [rememberChoice, setRememberChoice] = useState<{ personId: string; on: boolean } | null>(null)

  const plan = draft
    ? planPersonPayment(draft, { amountCents, date: t.occurred_on, candidates: openDebts, categories })
    : null
  const person = people.find((p) => p.id === draft?.personId)
  const memory = person ? senderMemory(t.merchant, person, senders, people, otherMovements) : null
  const remember = memory
    ? rememberChoice?.personId === person?.id
      ? Boolean(rememberChoice?.on)
      : memory.defaultOn
    : false

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!plan) return setValidationError('Elige quién te pagó.')
    if (!t.account_id && !accountId) return setValidationError('Elige una cuenta.')
    if ('error' in plan.result) return setValidationError(plan.result.error)
    setValidationError(null)
    onSubmit(paymentInput(t, amountCents, plan.result, remember, accountId).input)
  }

  const shownError = validationError ?? error

  return (
    <form className="form" onSubmit={handleSubmit} noValidate>
      <div className="payment-sheet__header">
        <p className="hero-number">{formatCents(amountCents)}</p>
        <p className="hero-sub">
          {[t.description || t.merchant, formatShortDate(t.occurred_on)].filter(Boolean).join(' · ')}
        </p>
      </div>
      <PersonPaymentFields
        people={people}
        candidates={openDebts}
        categories={categories}
        recentCategoryIds={recentCategoryIds}
        date={t.occurred_on}
        draft={draft}
        plan={plan}
        onChange={(next) => {
          setDraft(next)
          setValidationError(null)
        }}
        emptyLabel="Elige a la persona"
        senderMemory={memory}
        rememberSender={remember}
        onRememberSenderChange={(on) => person && setRememberChoice({ personId: person.id, on })}
      />
      {!t.account_id && (
        <div className="group">
          <SelectRow
            label="Cuenta"
            value={accountId}
            onChange={setAccountId}
            placeholder="Elige una cuenta"
            options={accounts.filter((a) => !a.archived).map((a) => ({ value: a.id, label: a.name }))}
          />
        </div>
      )}
      {shownError && (
        <p className="alert" role="alert">
          {shownError}
        </p>
      )}
      <button type="submit" className="button button--primary" disabled={busy}>
        {busy ? 'Guardando…' : 'Ligar y confirmar'}
      </button>
    </form>
  )
}
