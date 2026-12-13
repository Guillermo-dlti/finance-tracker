import { budgetLevel, percentUsed } from '../../lib/budget'
import { formatCents } from '../../lib/money'

/** Warning text at 80 % and at 100 % of a budget or limit; null below 80 %. */
export function budgetWarning(spentCents: number, limitCents: number): string | null {
  const level = budgetLevel(spentCents, limitCents)
  if (level === 'ok') return null
  if (spentCents > limitCents) return `Te pasaste por ${formatCents(spentCents - limitCents)}.`
  if (level === 'over') return 'Llegaste al 100 %: ya no queda nada.'
  return `Llevas el ${percentUsed(spentCents, limitCents)} %.`
}
