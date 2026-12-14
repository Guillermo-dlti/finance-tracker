import { Link } from 'react-router'
import type { CategoryBreakdown, CategoryCost } from '../../lib/budget'
import { formatCents } from '../../lib/money'
import type { Category } from '../../lib/types'

const OTHERS_COLOR = '#4b5563'

/** "$gastado − $reembolsado = $te costó" when there was a refund, else the cost. */
function costText(c: CategoryCost): string {
  return c.refundedCents > 0
    ? `${formatCents(c.spentCents)} − ${formatCents(c.refundedCents)} = ${formatCents(c.costCents)}`
    : formatCents(c.costCents)
}

function CategoryRow({
  cost,
  month,
  categoriesById,
}: {
  cost: CategoryCost
  month: string
  categoriesById: Map<string, Category>
}) {
  const c = categoriesById.get(cost.categoryId)
  return (
    <li>
      <Link
        className="spending-list__row"
        to={`/movimientos?mes=${month}&categoria=${cost.categoryId}`}
      >
        <span
          className="spending-list__swatch"
          style={{ background: c?.color ?? OTHERS_COLOR }}
          aria-hidden="true"
        />
        <span className="spending-list__name">
          <span aria-hidden="true">{c?.icon ?? '📦'} </span>
          {c?.name ?? 'Sin categoría'}
        </span>
        <span className="spending-list__amount">{costText(cost)}</span>
        <span className="spending-list__chevron" aria-hidden="true">
          ›
        </span>
      </Link>
    </li>
  )
}

/**
 * "¿En qué se fue?": every category of the month by what it cost, the top 3
 * as in the bar and the rest under an expandable "Otras". Each row opens its
 * transactions. Refunds not split into a category go as a line at the end.
 */
export function SpendingList({
  breakdown,
  month,
  categoriesById,
}: {
  breakdown: CategoryBreakdown
  month: string
  categoriesById: Map<string, Category>
}) {
  const { top, others, othersCostCents, unassignedRefundCents } = breakdown
  if (top.length === 0 && others.length === 0 && unassignedRefundCents === 0) {
    return <p className="muted">Todavía no hay gastos este mes.</p>
  }

  return (
    <div className="spending-list">
      <ul className="spending-list__items">
        {top.map((c) => (
          <CategoryRow key={c.categoryId} cost={c} month={month} categoriesById={categoriesById} />
        ))}
        {others.length > 0 && (
          <li>
            <details className="spending-list__others">
              <summary className="spending-list__row">
                <span
                  className="spending-list__swatch"
                  style={{ background: OTHERS_COLOR }}
                  aria-hidden="true"
                />
                <span className="spending-list__name">Otras ({others.length})</span>
                <span className="spending-list__amount">{formatCents(othersCostCents)}</span>
                <span className="spending-list__chevron spending-list__chevron--toggle" aria-hidden="true">
                  ⌄
                </span>
              </summary>
              <ul className="spending-list__items spending-list__items--nested">
                {others.map((c) => (
                  <CategoryRow
                    key={c.categoryId}
                    cost={c}
                    month={month}
                    categoriesById={categoriesById}
                  />
                ))}
              </ul>
            </details>
          </li>
        )}
      </ul>
      {unassignedRefundCents > 0 && (
        <p className="muted">
          Reembolsos sin asignar: −{formatCents(unassignedRefundCents)} (ya restados de lo que te
          costó).{' '}
          <Link className="link" to={`/movimientos?mes=${month}&tipo=reembolsos`}>
            Ver reembolsos
          </Link>
        </p>
      )}
    </div>
  )
}
