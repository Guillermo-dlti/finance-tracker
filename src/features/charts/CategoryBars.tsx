import type { CategoryCosts } from '../../lib/budget'
import { formatCents } from '../../lib/money'
import type { Category } from '../../lib/types'
import type { ChartMode } from './chartModes'

interface Row {
  key: string
  name: string
  /** Value the row is sorted by and shows on the right. */
  cents: number
  /** Dark part of the bar: what it cost you, or the gross spending. */
  solidCents: number
  /** Light part of the bar: what was paid back. */
  refundedCents: number
  /** "Gastaste $X · te reembolsaron $Y" under a "Te costó" row with refunds. */
  note?: string
}

function rowsFor(
  mode: ChartMode,
  costs: CategoryCosts,
  categoriesById: Map<string, Category>,
): Row[] {
  const name = (id: string) => categoriesById.get(id)?.name ?? 'Sin categoría'

  if (mode === 'spent') {
    return costs.categories
      .filter((c) => c.spentCents > 0)
      .sort((a, b) => b.spentCents - a.spentCents)
      .map((c) => ({
        key: c.categoryId,
        name: name(c.categoryId),
        cents: c.spentCents,
        solidCents: c.spentCents,
        refundedCents: 0,
      }))
  }

  if (mode === 'refunds') {
    const rows: Row[] = costs.categories
      .filter((c) => c.refundedCents > 0)
      .sort((a, b) => b.refundedCents - a.refundedCents)
      .map((c) => ({
        key: c.categoryId,
        name: name(c.categoryId),
        cents: c.refundedCents,
        solidCents: 0,
        refundedCents: c.refundedCents,
      }))
    if (costs.unassignedRefundCents > 0) {
      rows.push({
        key: 'unassigned',
        name: 'Sin asignar',
        cents: costs.unassignedRefundCents,
        solidCents: 0,
        refundedCents: costs.unassignedRefundCents,
      })
    }
    return rows
  }

  // Te costó: what you paid dark, what was paid back light after it.
  return costs.categories
    .filter((c) => c.spentCents > 0 || c.refundedCents > 0)
    .sort((a, b) => b.costCents - a.costCents)
    .map((c) => ({
      key: c.categoryId,
      name: name(c.categoryId),
      cents: c.costCents,
      solidCents: Math.max(0, c.costCents),
      refundedCents: Math.max(0, Math.min(c.refundedCents, c.spentCents)),
      note:
        c.refundedCents > 0
          ? `Gastaste ${formatCents(c.spentCents)} · te reembolsaron ${formatCents(c.refundedCents)}`
          : undefined,
    }))
}

/**
 * Horizontal bars per category of one month, largest first, all on one scale.
 * In "Te costó" each bar has two tones: what you paid (dark) and what was
 * refunded (light). Names and amounts are text, so nothing relies on color.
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
  const max = Math.max(0, ...rows.map((r) => r.solidCents + r.refundedCents))
  const width = (cents: number) => (max > 0 ? (cents / max) * 100 : 0)

  if (rows.length === 0) {
    return (
      <p className="muted">
        {mode === 'refunds' ? 'No hay reembolsos en este mes.' : 'No hay gastos en este mes.'}
      </p>
    )
  }

  return (
    <ul className="category-bars">
      {rows.map((r) => (
        <li key={r.key} className="category-bars__row">
          <div className="category-bars__label">
            <span>{r.name}</span>
            <span className="category-bars__value">
              {mode === 'refunds' ? '−' : ''}
              {formatCents(r.cents)}
            </span>
          </div>
          <div className="category-bars__track" aria-hidden="true">
            {r.solidCents > 0 && (
              <span
                className="category-bars__solid"
                style={{ width: `${Math.max(1, width(r.solidCents))}%` }}
              />
            )}
            {r.refundedCents > 0 && (
              <span
                className="category-bars__refunded"
                style={{ width: `${Math.max(1, width(r.refundedCents))}%` }}
              />
            )}
          </div>
          {r.note && <p className="category-bars__note">{r.note}</p>}
        </li>
      ))}
    </ul>
  )
}
