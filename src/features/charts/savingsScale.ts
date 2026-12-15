import type { YearRow } from '../../lib/budget'

/**
 * Vertical range of the chart: from the lowest value (0 unless a month lost
 * money) to the highest saving or goal, so every bar and goal mark fits.
 */
export function savingsScale(rows: Pick<YearRow, 'savingsCents' | 'goalCents'>[]) {
  const values = rows.flatMap((r) => [r.savingsCents, r.goalCents ?? 0])
  const min = Math.min(0, ...values)
  const max = Math.max(0, ...values)
  return { min, max: max === min ? min + 1 : max }
}
