import { formatShortDate } from '../../lib/dates'
import { formatCents } from '../../lib/money'
import type { Category, DebtBalance } from '../../lib/types'
import { debtTitle } from './debtText'

/**
 * The message to send a person with what they still owe you:
 *
 *   Hola Ana 👋 Te paso el resumen de lo que tenemos pendiente:
 *   · Cena (10 dic): $300.00
 *   · Boletos (2 nov): $500.00 (ya me diste $200.00, faltan $300.00)
 *   Total: $600.00
 *
 * Only debts in your favor with something pending, oldest first. If you also
 * owe them something, it is taken off ("Menos lo que yo te debo") so the
 * total is the net, as the person's screen says. Null when, net, they owe
 * you nothing: there is nothing to ask for.
 */
export function debtShareText({
  name,
  debts,
  iOweCents,
  categoriesById,
}: {
  name: string
  /** The person's debts (any direction or state: only pending ones in your favor are used). */
  debts: readonly DebtBalance[]
  /** What you owe them, pending. */
  iOweCents: number
  categoriesById: Map<string, Category>
}): string | null {
  const owed = debts
    .filter((d) => d.direction === 'owed_to_me' && d.pending_cents > 0)
    .sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))
  const owedCents = owed.reduce((sum, d) => sum + d.pending_cents, 0)
  const totalCents = owedCents - Math.max(0, iOweCents)
  if (owed.length === 0 || totalCents <= 0) return null

  const lines = owed.map((d) => {
    const head = `· ${debtTitle(d, categoriesById)} (${formatShortDate(d.occurred_on)}): ${formatCents(d.amount_cents)}`
    return d.paid_cents > 0
      ? `${head} (ya me diste ${formatCents(d.paid_cents)}, faltan ${formatCents(d.pending_cents)})`
      : head
  })
  if (iOweCents > 0) lines.push(`· Menos lo que yo te debo: -${formatCents(iOweCents)}`)

  return [
    `Hola ${name.trim()} 👋 Te paso el resumen de lo que tenemos pendiente:`,
    ...lines,
    `Total: ${formatCents(totalCents)}`,
  ].join('\n')
}
