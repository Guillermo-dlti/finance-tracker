import type { BudgetTicket } from '../../lib/budget'
import { formatCents } from '../../lib/money'

export { fixedCategoryIds } from '../../lib/budget'

/** Accessible summary of the stacked budget bar. */
export function barLabel(ticket: BudgetTicket): string {
  const base = `Te costó ${formatCents(ticket.costCents)} de ${formatCents(ticket.budgetCents)} que puedes gastar`
  if (ticket.overCents > 0) return `${base}. Te pasaste por ${formatCents(ticket.overCents)}.`
  if (ticket.closed) return `${base}. Ahorraste ${formatCents(ticket.leftCents)}.`
  if (ticket.leftCents < 0) {
    return `${base}. Con los fijos por pagar te faltan ${formatCents(-ticket.leftCents)}.`
  }
  return `${base}. Te quedan ${formatCents(ticket.leftCents)}.`
}
