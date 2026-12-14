import type { BarSegment, BudgetConfig, BudgetTicket } from '../../lib/budget'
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

/** Key of the overlay of refunds without a category, for selection. */
export const UNASSIGNED_KEY = 'unassigned'

/** Name of a segment as shown in the legend and read by screen readers. */
export function segmentName(segment: BarSegment, categoriesById: Map<string, Category>): string {
  switch (segment.kind) {
    case 'category': {
      const c = categoriesById.get(segment.categoryIds[0])
      return c ? `${c.icon} ${c.name}` : 'Sin categoría'
    }
    case 'others':
      return `Otras (${segment.categoryIds.length})`
    case 'pending':
      return 'Fijos por pagar'
    case 'left':
      return 'Queda'
  }
}
