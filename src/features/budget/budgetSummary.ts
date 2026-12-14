import type { BudgetConfig, BudgetTicket } from '../../lib/budget'
import { formatCents } from '../../lib/money'
import type { Category } from '../../lib/types'

/** Fixed categories of the month: active ones, plus archived ones with a planned amount. */
export function fixedCategoryIds(categoriesById: Map<string, Category>, config: BudgetConfig): string[] {
  const planned = new Set(config.limits.map((l) => l.categoryId))
  return [...categoriesById.values()]
    .filter((c) => c.kind === 'expense' && c.is_fixed && (!c.archived || planned.has(c.id)))
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
    .map((c) => c.id)
}

/** Accessible summary of the stacked budget bar. */
export function barLabel(ticket: BudgetTicket): string {
  const base = `Te costó ${formatCents(ticket.costCents)} de ${formatCents(ticket.budgetCents)} que puedes gastar`
  if (ticket.overCents > 0) return `${base}. Te pasaste por ${formatCents(ticket.overCents)}.`
  if (ticket.leftCents < 0) {
    return `${base}. Con los fijos por pagar te faltan ${formatCents(-ticket.leftCents)}.`
  }
  return `${base}. Te quedan ${formatCents(ticket.leftCents)}.`
}
