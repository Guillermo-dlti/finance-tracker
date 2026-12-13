import type { BudgetLevel } from '../lib/budget'

/**
 * Horizontal bar of `value` over `max`. The fill stops at 100 %; the color
 * comes from the level (ok / warning at 80 % / over at 100 %).
 */
export function ProgressBar({
  value,
  max,
  level = 'ok',
  label,
  valueText,
}: {
  value: number
  max: number
  level?: BudgetLevel | 'neutral'
  label: string
  valueText: string
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : value > 0 ? 100 : 0
  return (
    <div
      className={`progress progress--${level}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-valuetext={valueText}
    >
      <div className="progress__fill" style={{ width: `${pct}%` }} />
    </div>
  )
}
