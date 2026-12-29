import { CategoryRow } from '../../components/CategoryPicker'
import { SelectRow } from '../../components/FormRows'
import { Icon } from '../../components/Icon'
import { formatShortDate } from '../../lib/dates'
import { formatCents } from '../../lib/money'
import type { Category, DebtBalance, Person } from '../../lib/types'
import { BudgetMonthRow, RefundSplitFields } from '../transactions/IncomeBudgetFields'
import { debtSubtitle, debtTitle } from './debtText'
import { debtClass } from './debts'
import {
  debtsOwedBy,
  newPaymentDraft,
  surplusCategories,
  toggleDebt,
  type PersonPaymentDraft,
  type PersonPaymentPlan,
} from './personPayment'
import { RememberSenderRow } from './RememberSenderRow'
import type { SenderMemory } from './senderMemory'

/**
 * "Te pagó": who paid, which of their debts it covers (oldest first, or by
 * hand) and where what is left over goes. Used by quick entry and Por revisar;
 * `plan` is planPersonPayment of the draft.
 */
export function PersonPaymentFields({
  people,
  candidates,
  categories,
  recentCategoryIds,
  date,
  draft,
  plan,
  onChange,
  emptyLabel = 'Nadie',
  senderMemory,
  rememberSender = false,
  onRememberSenderChange,
}: {
  people: Person[]
  /** Debts the movement can pay (open ones, plus the ones it already pays). */
  candidates: DebtBalance[]
  categories: Category[]
  recentCategoryIds: (string | null)[]
  date: string
  draft: PersonPaymentDraft | null
  plan: PersonPaymentPlan | null
  onChange: (draft: PersonPaymentDraft | null) => void
  /** What the person row says without one. */
  emptyLabel?: string
  /** "Recordar esta cuenta para {persona}", when the movement has a sender to remember. */
  senderMemory?: SenderMemory | null
  rememberSender?: boolean
  onRememberSenderChange?: (remember: boolean) => void
}) {
  const choices = people.filter(
    (p) => p.id === draft?.personId || debtsOwedBy(candidates, p.id).length > 0,
  )
  if (choices.length === 0) return null

  function choosePerson(personId: string) {
    if (!personId) return onChange(null)
    // The debts are someone else's now; where the rest goes stays.
    onChange(draft ? { ...draft, personId, edits: {} } : newPaymentDraft(personId))
  }

  return (
    <>
      <section className="section" aria-labelledby="payment-title">
        <div className="section__header">
          <h3 className="section__title" id="payment-title">
            Pago de deuda
          </h3>
        </div>
        <div className="group">
          <SelectRow
            label="Te pagó"
            value={draft?.personId ?? ''}
            placeholder={emptyLabel}
            onChange={choosePerson}
            options={choices.map((p) => ({ value: p.id, label: p.name }))}
          />
          {draft && senderMemory && (
            <RememberSenderRow
              memory={senderMemory}
              checked={rememberSender}
              onChange={(on) => onRememberSenderChange?.(on)}
            />
          )}
        </div>
      </section>
      {draft && plan && (
        <>
          <DebtSpread draft={draft} plan={plan} date={date} categories={categories} onChange={onChange} />
          {plan.spread.leftCents > 0 && (
            <Surplus
              draft={draft}
              plan={plan}
              date={date}
              categories={categories}
              recentCategoryIds={recentCategoryIds}
              onChange={onChange}
            />
          )}
        </>
      )}
    </>
  )
}

interface PartProps {
  draft: PersonPaymentDraft
  plan: PersonPaymentPlan
  date: string
  categories: Category[]
  onChange: (draft: PersonPaymentDraft) => void
}

/** Every open debt with a mark and how much of the payment it gets. */
function DebtSpread({ draft, plan, date, categories, onChange }: PartProps) {
  const { spread, debts } = plan
  const categoriesById = new Map(categories.map((c) => [c.id, c]))
  const total = spread.leftCents + spread.lines.reduce((sum, l) => sum + l.cents, 0)
  const pending = spread.lines.reduce((sum, l) => sum + l.debt.pending_cents - l.cents, 0)
  const paid = new Set(spread.lines.filter((l) => l.checked).map((l) => debtClass(l.debt)))
  const byHand = Object.keys(draft.edits).length > 0

  return (
    <section className="section" aria-labelledby="spread-title">
      <div className="section__header">
        <h3 className="section__title" id="spread-title">
          Deudas que paga
        </h3>
        {byHand && (
          <button
            type="button"
            className="section__action"
            onClick={() => onChange({ ...draft, edits: {} })}
          >
            Reparto automático
          </button>
        )}
      </div>
      <ul className="group">
        {spread.lines.map((line) => {
          const title = debtTitle(line.debt, categoriesById)
          return (
            <li key={line.debt.id} className="row spread-row">
              <label className="spread-row__label">
                <input
                  type="checkbox"
                  className="spread-row__check"
                  checked={line.checked}
                  onChange={(e) =>
                    onChange({
                      ...draft,
                      edits: toggleDebt(total, debts, draft.edits, line.debt.id, e.target.checked),
                    })
                  }
                />
                <span className="select-mark" data-on={line.checked || undefined} aria-hidden="true">
                  <Icon name="check" size={14} strokeWidth={3} />
                </span>
                <span className="row__text">
                  <span className="row__title">{title}</span>
                  <span className="row__subtitle">
                    {formatShortDate(line.debt.occurred_on)} · debe{' '}
                    {formatCents(line.debt.pending_cents)}
                  </span>
                </span>
              </label>
              <input
                className="split-row__amount"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                aria-label={`Cuánto va a ${title}, ${debtSubtitle(line.debt, categoriesById)}`}
                value={line.amount}
                onChange={(e) =>
                  onChange({
                    ...draft,
                    edits: { ...draft.edits, [line.debt.id]: { amount: e.target.value } },
                  })
                }
              />
            </li>
          )
        })}
        {paid.has('refund') && (
          <li>
            <BudgetMonthRow
              label="El reembolso cuenta para"
              date={date}
              isRefund
              value={draft.refundMonth}
              onChange={(refundMonth) => onChange({ ...draft, refundMonth })}
            />
          </li>
        )}
      </ul>
      <div className="section__footer">
        <p className={`split-total${spread.error ? ' split-total--over' : ''}`} aria-live="polite">
          {spread.error ??
            (pending > 0 ? `Queda pendiente ${formatCents(pending)}` : 'Queda saldado')}
        </p>
        {paid.has('refund') && (
          <p>Lo de tus gastos entra como reembolso a la categoría de cada uno.</p>
        )}
        {paid.has('settlement') && (
          <p>Lo anotado sin movimiento va a "Cobro de deuda": no cuenta como ingreso.</p>
        )}
      </div>
    </section>
  )
}

/** "Sobrante": what the payment brings on top of the debts, and its category. */
function Surplus({
  draft,
  plan,
  date,
  categories,
  recentCategoryIds,
  onChange,
}: PartProps & { recentCategoryIds: (string | null)[] }) {
  const { spread, surplusCategory } = plan
  const isRefund = Boolean(surplusCategory?.is_refund)
  // The refund of the debts already says its month: it is the same refund.
  const refundShown = spread.lines.some((l) => l.checked && debtClass(l.debt) === 'refund')

  return (
    <>
      <section className="section" aria-labelledby="surplus-title">
        <div className="section__header">
          <h3 className="section__title" id="surplus-title">
            Sobrante
          </h3>
          <span className="surplus-amount">{formatCents(spread.leftCents)}</span>
        </div>
        <div className="group">
          <CategoryRow
            label="Categoría del sobrante"
            options={surplusCategories(categories, surplusCategory?.id ?? null)}
            recentIds={recentCategoryIds}
            value={surplusCategory?.id ?? null}
            onChange={(surplusCategoryId) => onChange({ ...draft, surplusCategoryId })}
          />
          {surplusCategory && !(isRefund && refundShown) && (
            <BudgetMonthRow
              label="El sobrante cuenta para"
              date={date}
              isRefund={isRefund}
              value={isRefund ? draft.refundMonth : draft.surplusMonth}
              onChange={(month) =>
                onChange(isRefund ? { ...draft, refundMonth: month } : { ...draft, surplusMonth: month })
              }
            />
          )}
        </div>
      </section>
      {isRefund && (
        <RefundSplitFields
          idPrefix="surplus"
          categories={categories}
          refundCents={spread.leftCents}
          rows={draft.splitRows}
          onChange={(splitRows) => onChange({ ...draft, splitRows })}
        />
      )}
    </>
  )
}
