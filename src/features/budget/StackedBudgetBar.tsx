import type { CSSProperties } from 'react'
import type { BarSegment, StackedBar } from '../../lib/budget'
import { formatCents } from '../../lib/money'
import { textColorOn } from '../../lib/palette'
import type { Category } from '../../lib/types'

const OTHERS_COLOR = '#4b5563'

const pct = (cents: number, total: number) => `${total > 0 ? (cents / total) * 100 : 0}%`

/** First word of a category name, for the label inside its segment. */
function shortName(name: string): string {
  return name.split(/\s+/)[0]
}

function Segment({
  segment,
  budgetCents,
  leftCents,
  categoriesById,
  compact,
}: {
  segment: BarSegment
  budgetCents: number
  leftCents: number
  categoriesById: Map<string, Category>
  compact: boolean
}) {
  const style: CSSProperties = { width: pct(segment.cents, budgetCents) }
  let icon = ''
  let name = ''
  if (segment.kind === 'category') {
    const c = categoriesById.get(segment.categoryIds[0])
    const color = c?.color ?? OTHERS_COLOR
    Object.assign(style, { background: color, color: textColorOn(color) })
    icon = c?.icon ?? '📦'
    name = shortName(c?.name ?? 'Categoría')
  } else if (segment.kind === 'others') {
    Object.assign(style, { background: OTHERS_COLOR, color: textColorOn(OTHERS_COLOR) })
    name = 'Otras'
  }

  return (
    <span className={`budget-bar__segment budget-bar__segment--${segment.kind}`} style={style}>
      {segment.kind === 'left' && !compact ? (
        <span className="budget-bar__label budget-bar__label--left">
          Te quedan {formatCents(leftCents)}
        </span>
      ) : segment.kind === 'category' || segment.kind === 'others' ? (
        <span className="budget-bar__label">
          {icon && (
            <span className="budget-bar__icon" aria-hidden="true">
              {icon}
            </span>
          )}
          {!compact && <span className="budget-bar__name">{name}</span>}
        </span>
      ) : null}
    </span>
  )
}

/**
 * The month's budget as one bar that always measures what you can spend: the
 * top categories by what they cost (in their color, with emoji and short name
 * when it fits), "Otras", fixed still to pay (hatched) and what is left (light
 * gray). Refunds are not drawn. Past the budget the bar is full and a second,
 * red bar below shows by how much, in proportion.
 *
 * `compact` (Home) is shorter and shows only emojis.
 */
export function StackedBudgetBar({
  bar,
  categoriesById,
  compact = false,
  label,
}: {
  bar: StackedBar
  categoriesById: Map<string, Category>
  compact?: boolean
  /** Accessible summary of the bar. */
  label: string
}) {
  const { budgetCents, overCents } = bar
  return (
    <div className={`budget-bar${compact ? ' budget-bar--compact' : ''}`} role="img" aria-label={label}>
      <div className="budget-bar__track">
        {bar.segments.map((s) => (
          <Segment
            key={s.key}
            segment={s}
            budgetCents={budgetCents}
            leftCents={bar.leftCents}
            categoriesById={categoriesById}
            compact={compact}
          />
        ))}
      </div>
      {overCents > 0 && (
        <div className="budget-bar__over">
          <span
            className="budget-bar__over-fill"
            style={{ width: pct(Math.min(overCents, budgetCents || overCents), budgetCents || overCents) }}
          />
          <span className="budget-bar__over-text">
            {bar.overOnlyByPending ? 'Con los fijos por pagar te pasarías por' : 'Te pasaste por'}{' '}
            {formatCents(overCents)}
          </span>
        </div>
      )}
    </div>
  )
}
