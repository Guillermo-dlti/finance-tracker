import { centsToInput, formatCents, parseAmountToCents } from '../../lib/money'
import type { RefundSplit } from '../../lib/types'

/** One editable row of a refund split: category and typed amount. */
export interface SplitRow {
  categoryId: string
  amount: string
}

/** refund_splits from the database → editable rows. */
export function splitRowsFromDb(splits: RefundSplit[] | null | undefined): SplitRow[] {
  return (splits ?? []).map((s) => ({
    categoryId: s.category_id,
    amount: centsToInput(s.amount_cents),
  }))
}

/** Sum of the rows that have a valid amount. */
export function splitTotal(rows: SplitRow[]): number {
  return rows.reduce((sum, r) => sum + (parseAmountToCents(r.amount) ?? 0), 0)
}

/** What a new row should propose: what is still unassigned, if anything. */
export function nextSplitAmount(rows: SplitRow[], refundCents: number | null): string {
  if (!refundCents) return ''
  const left = refundCents - splitTotal(rows)
  return left > 0 ? centsToInput(left) : ''
}

export type SplitResult = { splits: RefundSplit[] } | { error: string }

/**
 * Validates the rows against the refund amount and returns what to store.
 * Rows left completely empty are dropped.
 */
export function splitsToDb(rows: SplitRow[], refundCents: number): SplitResult {
  const splits: RefundSplit[] = []
  const seen = new Set<string>()
  for (const row of rows) {
    if (!row.categoryId && !row.amount.trim()) continue
    if (!row.categoryId) return { error: 'Elige la categoría de cada parte del reembolso.' }
    const cents = parseAmountToCents(row.amount)
    if (!cents || cents <= 0) return { error: 'Cada parte del reembolso necesita un monto mayor a cero.' }
    if (seen.has(row.categoryId)) return { error: 'Repetiste una categoría en el reparto.' }
    seen.add(row.categoryId)
    splits.push({ category_id: row.categoryId, amount_cents: cents })
  }
  const total = splits.reduce((sum, s) => sum + s.amount_cents, 0)
  if (total > refundCents) {
    return { error: `Repartiste ${formatCents(total - refundCents)} más que el reembolso.` }
  }
  return { splits }
}
