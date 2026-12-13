import { ProgressBar } from '../../components/ProgressBar'
import { budgetLevel, remaining } from '../../lib/budget'
import { formatCents } from '../../lib/money'
import { budgetWarning } from './budgetText'

/**
 * Spent against the month's budget: bar, what is left and what is left per
 * day (counting today). Used on the Budget screen and, shorter, on Home.
 */
export function BudgetProgress({
  budgetCents,
  spentCents,
  refundCents = 0,
  today,
}: {
  budgetCents: number
  /** Net spending: expenses minus refunds. */
  spentCents: number
  refundCents?: number
  today: string
}) {
  const level = budgetLevel(spentCents, budgetCents)
  const left = remaining(budgetCents, spentCents, today)
  const warning = budgetWarning(spentCents, budgetCents)

  return (
    <div className="budget-progress">
      <p className="budget-progress__amounts">
        <strong>{formatCents(spentCents)}</strong>
        <span className="muted"> de {formatCents(budgetCents)}</span>
      </p>
      {refundCents > 0 && (
        <p className="muted">Ya con −{formatCents(refundCents)} de reembolsos.</p>
      )}
      <ProgressBar
        value={spentCents}
        max={budgetCents}
        level={level}
        label="Gastado del presupuesto"
        valueText={`${formatCents(spentCents)} de ${formatCents(budgetCents)}`}
      />
      {left.remainingCents > 0 ? (
        <p>
          Quedan <strong>{formatCents(left.remainingCents)}</strong>
          <span className="muted">
            {' · '}
            {formatCents(left.perDayCents)} por día
            {left.daysLeft === 1 ? ' (último día)' : ` (${left.daysLeft} días)`}
          </span>
        </p>
      ) : null}
      {warning && (
        <p className={`budget-warning budget-warning--${level}`} role="status">
          {warning}
        </p>
      )}
    </div>
  )
}
