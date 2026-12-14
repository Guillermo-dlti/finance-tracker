/** What the per-category chart shows. */
export type ChartMode = 'cost' | 'spent' | 'refunds'

export const CHART_MODE_LABELS: Record<ChartMode, string> = {
  cost: 'Te costó',
  spent: 'Gastaste',
  refunds: 'Reembolsos',
}
