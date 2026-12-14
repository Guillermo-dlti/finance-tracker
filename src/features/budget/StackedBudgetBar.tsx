import type { CSSProperties } from 'react'
import type { BarSegment, StackedBar } from '../../lib/budget'
import { formatCents } from '../../lib/money'
import type { Category } from '../../lib/types'
import { segmentName, UNASSIGNED_KEY } from './budgetSummary'

const pct = (cents: number, scale: number) => `${(Math.max(0, cents) / scale) * 100}%`

function segmentStyle(segment: BarSegment, categoriesById: Map<string, Category>): CSSProperties {
  if (segment.kind !== 'category') return {}
  return { '--segment-color': categoriesById.get(segment.categoryIds[0])?.color } as CSSProperties
}

/**
 * The month's budget as one bar: a segment per category by what it cost (in
 * its color), fixed still to pay (hatched), what is left (gray). Refunds
 * without a category are drawn hatched in green over the end of the
 * categories. Past the budget, the bar grows, a line marks where the budget
 * ends and the excess is outlined in red.
 *
 * `compact` (Home) is a picture only. The full version has a legend whose
 * items select a segment; tapping the bar selects too.
 */
export function StackedBudgetBar({
  bar,
  categoriesById,
  compact = false,
  selected,
  onSelect,
  label,
}: {
  bar: StackedBar
  categoriesById: Map<string, Category>
  compact?: boolean
  selected?: string | null
  onSelect?: (key: string | null) => void
  /** Accessible summary of the bar. */
  label: string
}) {
  const { scaleCents, budgetCents, overCents, refundOverlay } = bar
  const toggle = (key: string) => onSelect?.(selected === key ? null : key)

  const track = (
    <div
      className={`stacked__track${compact ? ' stacked__track--compact' : ''}`}
      role="img"
      aria-label={label}
    >
      {bar.segments.map((s) => (
        <span
          key={s.key}
          className={`stacked__segment stacked__segment--${s.kind}${
            selected && selected !== s.key ? ' stacked__segment--dim' : ''
          }`}
          style={{
            ...segmentStyle(s, categoriesById),
            left: pct(s.startCents, scaleCents),
            width: pct(s.cents, scaleCents),
          }}
          onClick={compact ? undefined : () => toggle(s.key)}
        />
      ))}
      {refundOverlay && (
        <span
          className="stacked__refund"
          style={{
            left: pct(refundOverlay.startCents, scaleCents),
            width: pct(refundOverlay.cents, scaleCents),
          }}
          onClick={compact ? undefined : () => toggle(UNASSIGNED_KEY)}
        />
      )}
      {overCents > 0 && (
        <>
          <span
            className="stacked__over"
            style={{ left: pct(budgetCents, scaleCents), width: pct(overCents, scaleCents) }}
          />
          <span className="stacked__limit" style={{ left: pct(budgetCents, scaleCents) }} />
        </>
      )}
    </div>
  )

  if (compact) return <div className="stacked">{track}</div>

  return (
    <div className="stacked">
      {track}
      <div className="stacked__scale" aria-hidden="true">
        <span>$0</span>
        <span>
          {overCents > 0 ? 'Puedes gastar ' : ''}
          {formatCents(budgetCents)}
          {overCents > 0 && <strong className="amount--expense"> · te pasas {formatCents(overCents)}</strong>}
        </span>
      </div>
      <ul className="stacked__legend">
        {bar.segments.map((s) => (
          <li key={s.key}>
            <button
              type="button"
              className="stacked__key"
              aria-pressed={selected === s.key}
              onClick={() => toggle(s.key)}
            >
              <span
                className={`stacked__swatch stacked__segment--${s.kind}`}
                style={segmentStyle(s, categoriesById)}
                aria-hidden="true"
              />
              <span className="stacked__key-name">{segmentName(s, categoriesById)}</span>
              <span className="stacked__key-amount">{formatCents(s.cents)}</span>
            </button>
          </li>
        ))}
        {refundOverlay && (
          <li>
            <button
              type="button"
              className="stacked__key"
              aria-pressed={selected === UNASSIGNED_KEY}
              onClick={() => toggle(UNASSIGNED_KEY)}
            >
              <span className="stacked__swatch stacked__refund--swatch" aria-hidden="true" />
              <span className="stacked__key-name">Reembolsos sin asignar</span>
              <span className="stacked__key-amount">−{formatCents(refundOverlay.cents)}</span>
            </button>
          </li>
        )}
      </ul>
    </div>
  )
}
