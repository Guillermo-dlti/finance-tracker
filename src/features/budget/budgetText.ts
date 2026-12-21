import { budgetLevel, percentUsed, type BudgetTicket, type FixedItem } from '../../lib/budget'
import { formatCents } from '../../lib/money'

/** Warning text at 80 % and at 100 % of a budget or limit; null below 80 %. */
export function budgetWarning(spentCents: number, limitCents: number): string | null {
  const level = budgetLevel(spentCents, limitCents)
  if (level === 'ok') return null
  if (spentCents > limitCents) return `Te pasaste por ${formatCents(spentCents - limitCents)}.`
  if (level === 'over') return 'Llegaste al 100 %: ya no queda nada.'
  return `Llevas el ${percentUsed(spentCents, limitCents)} %.`
}

/** State of a fixed expense this month, under its name in Presupuesto. */
export function fixedStatus(item: FixedItem): string {
  if (item.plannedCents === 0) return 'Sin monto planeado'
  // The month is over and it was not (all) charged.
  if (item.missedCents > 0) {
    return item.spentCents > 0
      ? `Se cargó ${formatCents(item.spentCents)} de ${formatCents(item.plannedCents)}`
      : 'No se cargó'
  }
  if (item.pendingCents === 0) {
    return item.refundedCents > 0 ? 'Cargado y reembolsado' : 'Ya cargado'
  }
  if (item.spentCents > 0) {
    return `Por cargar · ${formatCents(item.spentCents)} de ${formatCents(item.plannedCents)}`
  }
  return 'Por cargar'
}

export interface BudgetHero {
  /** "Te quedan" */
  label: string
  amountCents: number
  /** Cost passed the budget: the only red number. */
  over: boolean
  /** "$X por día · N días restantes"; null when nothing is left. */
  detail: string | null
}

/** The big number of the month (Home and Presupuesto), from the budget ticket. */
export function budgetHero(
  ticket: Pick<BudgetTicket, 'overCents' | 'leftCents' | 'daysLeft' | 'perDayCents'>,
): BudgetHero {
  if (ticket.overCents > 0) {
    return { label: 'Te pasaste por', amountCents: ticket.overCents, over: true, detail: null }
  }
  if (ticket.leftCents < 0) {
    return {
      label: 'Con los fijos por pagar te faltan',
      amountCents: -ticket.leftCents,
      over: false,
      detail: null,
    }
  }
  const days = ticket.daysLeft === 1 ? 'último día' : `${ticket.daysLeft} días restantes`
  return {
    label: 'Te quedan',
    amountCents: ticket.leftCents,
    over: false,
    detail: ticket.leftCents > 0 ? `${formatCents(ticket.perDayCents)} por día · ${days}` : null,
  }
}
