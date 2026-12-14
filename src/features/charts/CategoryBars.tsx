import type { CSSProperties } from 'react'
import type { CategoryCosts } from '../../lib/budget'
import { formatCents } from '../../lib/money'
import type { Category } from '../../lib/types'
import type { ChartMode } from './chartModes'

interface Row {
  key: string
  name: string
  icon: string
  color: string
  /** Value the row is sorted and shared by. */
  cents: number
  /** "Te costó" mode: the part paid back, drawn lighter after what you paid. */
  refundedCents: number
  /** Length of the whole bar. */
  barCents: number
  text: string
}

const UNASSIGNED_COLOR = '#9ca3af'

function rowsFor(
  mode: ChartMode,
  costs: CategoryCosts,
  categoriesById: Map<string, Category>,
): Row[] {
  const base = (id: string) => {
    const c = categoriesById.get(id)
    return { key: id, name: c?.name ?? 'Sin categoría', icon: c?.icon ?? '📦', color: c?.color ?? UNASSIGNED_COLOR }
  }

  if (mode === 'spent') {
    return costs.categories
      .filter((c) => c.spentCents > 0)
      .sort((a, b) => b.spentCents - a.spentCents)
      .map((c) => ({
        ...base(c.categoryId),
        cents: c.spentCents,
        refundedCents: 0,
        barCents: c.spentCents,
        text: formatCents(c.spentCents),
      }))
  }

  if (mode === 'refunds') {
    const rows: Row[] = costs.categories
      .filter((c) => c.refundedCents > 0)
      .sort((a, b) => b.refundedCents - a.refundedCents)
      .map((c) => ({
        ...base(c.categoryId),
        cents: c.refundedCents,
        refundedCents: 0,
        barCents: c.refundedCents,
        text: formatCents(c.refundedCents),
      }))
    if (costs.unassignedRefundCents > 0) {
      rows.push({
        key: 'unassigned',
        name: 'Sin asignar',
        icon: '↩️',
        color: UNASSIGNED_COLOR,
        cents: costs.unassignedRefundCents,
        refundedCents: 0,
        barCents: costs.unassignedRefundCents,
        text: formatCents(costs.unassignedRefundCents),
      })
    }
    return rows
  }

  // Te costó: what you paid in solid color, what was paid back lighter.
  return costs.categories
    .filter((c) => c.spentCents > 0 || c.refundedCents > 0)
    .map((c) => {
      const paid = Math.max(0, c.costCents)
      const refunded = Math.max(0, Math.min(c.refundedCents, c.spentCents))
      return {
        ...base(c.categoryId),
        cents: c.costCents,
        refundedCents: refunded,
        barCents: paid + refunded,
        text:
          c.refundedCents > 0
            ? `${formatCents(c.spentCents)} − ${formatCents(c.refundedCents)} = ${formatCents(c.costCents)}`
            : formatCents(c.costCents),
      }
    })
}

/**
 * Horizontal bars per category of one month, largest first. In "Te costó"
 * each bar shows in two tones the part you paid and the part refunded, with
 * "gastaste − reembolsado = te costó".
 */
export function CategoryBars({
  mode,
  costs,
  categoriesById,
}: {
  mode: ChartMode
  costs: CategoryCosts
  categoriesById: Map<string, Category>
}) {
  const rows = rowsFor(mode, costs, categoriesById)
  const total = rows.reduce((sum, r) => sum + Math.max(0, r.cents), 0)
  const max = Math.max(0, ...rows.map((r) => r.barCents))

  if (rows.length === 0) {
    return (
      <p className="muted">
        {mode === 'refunds' ? 'No hay reembolsos en este mes.' : 'No hay gastos en este mes.'}
      </p>
    )
  }

  return (
    <ul className="category-bars">
      {rows.map((r) => {
        const pct = total > 0 ? Math.round((Math.max(0, r.cents) * 100) / total) : 0
        const paidWidth = max > 0 ? ((r.barCents - r.refundedCents) / max) * 100 : 0
        const refundWidth = max > 0 ? (r.refundedCents / max) * 100 : 0
        return (
          <li key={r.key} className="category-bars__row">
            <div className="category-bars__label">
              <span>
                <span aria-hidden="true">{r.icon} </span>
                {r.name}
              </span>
              <span className="category-bars__value">
                {r.text} <span className="muted">· {pct} %</span>
              </span>
            </div>
            <div
              className="category-bars__track"
              style={{ '--bar-color': r.color } as CSSProperties}
              aria-hidden="true"
            >
              {paidWidth > 0 && (
                <span className="category-bars__paid" style={{ width: `${Math.max(1, paidWidth)}%` }} />
              )}
              {refundWidth > 0 && (
                <span
                  className="category-bars__refunded"
                  style={{ width: `${Math.max(1, refundWidth)}%` }}
                />
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
