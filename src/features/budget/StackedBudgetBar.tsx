import { useState, type CSSProperties } from 'react'
import { percentUsed, type BarSegment, type StackedBar } from '../../lib/budget'
import { formatCents } from '../../lib/money'
import type { Category } from '../../lib/types'

interface Part {
  segment: BarSegment
  name: string
  /** What it cost (or is still to pay), not its share of a full bar. */
  amountCents: number
}

/** Name and amount of each part the bar lets you pick; what is left is not one. */
function barParts(
  bar: StackedBar,
  costByCategory: Map<string, number>,
  pendingCents: number,
  categoriesById: Map<string, Category>,
): Part[] {
  return bar.segments.flatMap((segment): Part[] => {
    const cost = segment.categoryIds.reduce((sum, id) => sum + (costByCategory.get(id) ?? 0), 0)
    switch (segment.kind) {
      case 'category':
        return [
          {
            segment,
            name: categoriesById.get(segment.categoryIds[0])?.name ?? 'Categoría',
            amountCents: cost,
          },
        ]
      case 'others': {
        const n = segment.categoryIds.length
        return [{ segment, name: n === 1 ? 'Otra categoría' : `Otras ${n} categorías`, amountCents: cost }]
      }
      case 'pending':
        return [{ segment, name: 'Fijos por pagar', amountCents: pendingCents }]
      default:
        return []
    }
  })
}

/**
 * The month's budget as one bar that always measures what you can spend: the
 * top categories by what they cost and "Otras" in grays from dark to light,
 * fixed still to pay hatched, and what is left as the bare track. Refunds are
 * not drawn. No text inside: tapping a part highlights it in the accent and
 * names it below; the first one starts picked. Past the budget the bar is
 * full and a second bar below shows by how much, in proportion: red when it
 * was overspent, hatched when only fixed still to pay would pass it.
 */
export function StackedBudgetBar({
  bar,
  costByCategory,
  pendingCents,
  categoriesById,
  label,
}: {
  bar: StackedBar
  /** What each category cost this month. */
  costByCategory: Map<string, number>
  /** Fixed still to pay. */
  pendingCents: number
  categoriesById: Map<string, Category>
  /** Accessible summary of the bar. */
  label: string
}) {
  const parts = barParts(bar, costByCategory, pendingCents, categoriesById)
  const [pickedKey, setPickedKey] = useState<string | null>(null)
  const picked = parts.find((p) => p.segment.key === pickedKey) ?? parts[0]
  const { budgetCents, overCents } = bar
  // Grays from dark to light by what they cost; fixed still to pay is hatched in CSS.
  const grays = new Map(
    bar.segments
      .filter((s) => s.kind === 'category' || s.kind === 'others')
      .map((s, i) => [s.key, `var(--cat-${Math.min(4, i + 1)})`]),
  )

  return (
    <div className="budget-bar">
      <div className="budget-bar__track" role="group" aria-label={label}>
        {bar.segments.map((segment) => {
          const grow = { flexGrow: segment.cents }
          if (segment.kind === 'left') {
            return <span key={segment.key} className="budget-bar__segment budget-bar__segment--left" style={grow} />
          }
          const part = parts.find((p) => p.segment === segment)!
          const classes = ['budget-bar__segment', `budget-bar__segment--${segment.kind}`]
          if (picked === part) classes.push('budget-bar__segment--picked')
          const gray = grays.has(segment.key) ? { '--segment': grays.get(segment.key) } : {}
          return (
            <button
              key={segment.key}
              type="button"
              className={classes.join(' ')}
              style={{ ...grow, ...gray } as CSSProperties}
              aria-label={`${part.name}: ${formatCents(part.amountCents)}`}
              aria-pressed={picked === part}
              onClick={() => setPickedKey(segment.key)}
            />
          )
        })}
      </div>
      {overCents > 0 && (
        <div className={`budget-bar__over${bar.overOnlyByPending ? ' budget-bar__over--pending' : ''}`}>
          <span
            className="budget-bar__over-fill"
            style={{ width: `${(Math.min(overCents, budgetCents || overCents) / (budgetCents || overCents)) * 100}%` }}
          />
        </div>
      )}
      {picked && (
        <>
          <p className="budget-bar__picked" aria-live="polite">
            <span className="budget-bar__picked-name">
              {picked.name} · {formatCents(picked.amountCents)}
            </span>
            {' '}
            <span>
              {percentUsed(picked.amountCents, budgetCents)} % de {formatCents(budgetCents)}
            </span>
          </p>
          <p className="budget-bar__hint">Toca la barra para ver cada categoría</p>
        </>
      )}
    </div>
  )
}
