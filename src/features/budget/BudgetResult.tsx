import type { BudgetTicket } from '../../lib/budget'
import { formatCents } from '../../lib/money'
import { percentUsed } from '../../lib/budget'

/**
 * Bottom line of the budget: what is left and per day, or by how much it was
 * passed. Counts fixed expenses still to pay, so the daily amount is real.
 */
export function BudgetResult({ ticket }: { ticket: BudgetTicket }) {
  if (ticket.overCents > 0) {
    return (
      <p className="budget-result budget-result--over" role="status">
        Te pasaste por <strong>{formatCents(ticket.overCents)}</strong>
      </p>
    )
  }
  if (ticket.leftCents < 0) {
    return (
      <p className="budget-result budget-result--over" role="status">
        Con los fijos por pagar te faltan <strong>{formatCents(-ticket.leftCents)}</strong>
      </p>
    )
  }
  const committed = ticket.costCents + ticket.fixed.pendingCents
  return (
    <div className={`budget-result budget-result--${ticket.level}`} role="status">
      <p>
        Te quedan <strong>{formatCents(ticket.leftCents)}</strong>
        {ticket.leftCents > 0 && (
          <span>
            {' · '}
            {formatCents(ticket.perDayCents)} por día
            <span className="muted">
              {ticket.daysLeft === 1 ? ' (último día)' : ` (${ticket.daysLeft} días)`}
            </span>
          </span>
        )}
      </p>
      {ticket.level === 'warning' && (
        <p className="budget-result__note">
          Llevas el {percentUsed(committed, ticket.budgetCents)} % de lo que puedes gastar.
        </p>
      )}
    </div>
  )
}
