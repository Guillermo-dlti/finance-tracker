import { SelectRow } from '../../components/FormRows'
import { SegmentedControl } from '../../components/SegmentedControl'
import { formatCents } from '../../lib/money'
import type { Category, DebtBalance, Person } from '../../lib/types'
import type { PaymentChoice, PaymentPlan } from './debtEntry'
import { debtTitle } from './debtText'
import { paymentOptions, type PaymentKind } from './debts'
import { RememberSenderRow } from './RememberSenderRow'
import type { SenderMemory } from './senderMemory'

type ExpenseKind = Exclude<PaymentKind, 'owed'>

const KIND_LABELS: Record<ExpenseKind, string> = {
  i_owe_expense: 'Gastos tuyos',
  i_owe_borrowed: 'Te prestó',
}

const KIND_NOTES: Record<ExpenseKind, string> = {
  i_owe_expense: 'Cuenta como gasto en su categoría.',
  i_owe_borrowed: 'Va a "Pago de deuda": no cuenta en tu presupuesto.',
}

/**
 * "Pago de deuda" in an expense: it pays what you owe a person, oldest first.
 * What someone pays you is in PersonPaymentFields.
 */
export function PaymentFields({
  people,
  candidates,
  categoriesById,
  choice,
  plan,
  onChange,
  senderMemory,
  rememberSender = false,
  onRememberSenderChange,
}: {
  people: Person[]
  /** Debts the movement can pay (open ones, plus the ones it already pays). */
  candidates: DebtBalance[]
  categoriesById: Map<string, Category>
  choice: PaymentChoice | null
  plan: PaymentPlan | null
  onChange: (choice: PaymentChoice | null) => void
  /** "Recordar esta cuenta para {persona}", when the movement has a sender to remember. */
  senderMemory?: SenderMemory | null
  rememberSender?: boolean
  onRememberSenderChange?: (remember: boolean) => void
}) {
  const withDebts = new Set(
    candidates.filter((d) => d.direction === 'i_owe' && d.pending_cents > 0).map((d) => d.person_id),
  )
  const choices = people.filter((p) => withDebts.has(p.id) || p.id === choice?.personId)
  const options = choice ? paymentOptions(candidates, choice.personId, 'expense') : []
  const debtsById = new Map(candidates.map((d) => [d.id, d]))

  if (choices.length === 0) return null

  function choosePerson(personId: string) {
    if (!personId) return onChange(null)
    const [first] = paymentOptions(candidates, personId, 'expense')
    onChange(first ? { personId, kind: first.kind } : null)
  }

  const pendingAfter = plan
    ? plan.option.pendingCents - plan.allocations.reduce((sum, a) => sum + a.amountCents, 0)
    : 0

  return (
    <section className="section" aria-labelledby="payment-title">
      <div className="section__header">
        <h3 className="section__title" id="payment-title">
          Pago de deuda
        </h3>
      </div>
      <div className="group">
        <SelectRow
          label="Le pagas a"
          value={choice?.personId ?? ''}
          placeholder="Nadie"
          onChange={choosePerson}
          options={choices.map((p) => ({ value: p.id, label: p.name }))}
        />
        {choice && senderMemory && (
          <RememberSenderRow
            memory={senderMemory}
            checked={rememberSender}
            onChange={(on) => onRememberSenderChange?.(on)}
          />
        )}
      </div>
      {choice && options.length > 1 && (
        <SegmentedControl
          className="payment-class"
          label="Qué deudas paga"
          options={options.map((o) => ({ value: o.kind, label: KIND_LABELS[o.kind as ExpenseKind] }))}
          value={choice.kind}
          onChange={(kind) => onChange({ ...choice, kind })}
        />
      )}
      {plan && (
        <div className="section__footer" aria-live="polite">
          {plan.allocations.length > 0 ? (
            <ul className="payment-lines">
              {plan.allocations.map((a) => {
                const debt = debtsById.get(a.debtId)
                return (
                  <li key={a.debtId}>
                    {debt ? debtTitle(debt, categoriesById) : 'Deuda'} · {formatCents(a.amountCents)}
                  </li>
                )
              })}
            </ul>
          ) : (
            <p>Escribe el monto del pago.</p>
          )}
          <p className="split-total">
            {pendingAfter > 0 ? `Queda pendiente ${formatCents(pendingAfter)}` : 'Queda saldado'}
          </p>
          {plan.leftCents > 0 && plan.allocations.length > 0 && (
            <p>Sobran {formatCents(plan.leftCents)} que no pagan ninguna deuda.</p>
          )}
          <p>{KIND_NOTES[plan.option.kind as ExpenseKind]}</p>
        </div>
      )}
    </section>
  )
}
