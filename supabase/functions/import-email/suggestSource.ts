// Which earlier transaction a new import copies its category from.

/** How many earlier matches to look at, newest first. */
export const SUGGEST_LOOKBACK = 10

/** An earlier confirmed transaction, with the debt payments it made (embedded). */
export interface SuggestSource {
  category_id: string | null
  amount_cents: number | null
  refund_splits: unknown
  debt_payments?: { id: string }[] | null
}

/**
 * The newest match that was not paying someone's debt. A debt payment takes
 * its category and refund splits from the debts it paid (phase 7), so the
 * next deposit from the same sender would otherwise arrive with the split of
 * the previous payment already filled in.
 */
export function firstSuggestSource<T extends SuggestSource>(rows: T[]): T | undefined {
  return rows.find((row) => (row.debt_payments?.length ?? 0) === 0)
}
