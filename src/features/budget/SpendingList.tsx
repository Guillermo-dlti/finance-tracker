import { Link } from 'react-router'
import { Icon } from '../../components/Icon'
import type { CategoryBreakdown, CategoryCost } from '../../lib/budget'
import { formatCents } from '../../lib/money'
import type { Category } from '../../lib/types'

/** Width of the small bar: the cost against the largest one; a sliver if it cost anything. */
function barWidth(costCents: number, maxCents: number): string {
  if (costCents <= 0 || maxCents <= 0) return '0%'
  return `${Math.max(1, (costCents / maxCents) * 100)}%`
}

function CategoryRow({
  cost,
  maxCents,
  month,
  categoriesById,
}: {
  cost: CategoryCost
  maxCents: number
  month: string
  categoriesById: Map<string, Category>
}) {
  return (
    <li>
      <Link className="spending-row" to={`/movimientos?mes=${month}&categoria=${cost.categoryId}`}>
        <span className="spending-row__line">
          <span className="spending-row__name">
            {categoriesById.get(cost.categoryId)?.name ?? 'Sin categoría'}
          </span>
          <span className="spending-row__amount">{formatCents(cost.costCents)}</span>
        </span>
        <span className="spending-row__bar" aria-hidden="true">
          <span style={{ width: barWidth(cost.costCents, maxCents) }} />
        </span>
        {cost.refundedCents > 0 && (
          <span className="spending-row__note">
            Gastaste {formatCents(cost.spentCents)} · te reembolsaron {formatCents(cost.refundedCents)}
          </span>
        )}
      </Link>
    </li>
  )
}

/**
 * "En qué se fue": every category of the month by what it cost, with a small
 * gray bar against the largest. The top 3 as in the bar, the rest under an
 * expandable "Otras". Each row opens its transactions. Refunds not split into
 * a category go as a line at the end.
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
    return <p className="group group--padded muted">Todavía no hay gastos este mes.</p>
  }
  const maxCents = Math.max(0, ...top.map((c) => c.costCents), ...others.map((c) => c.costCents))
  const row = (c: CategoryCost) => (
    <CategoryRow
      key={c.categoryId}
      cost={c}
      maxCents={maxCents}
      month={month}
      categoriesById={categoriesById}
    />
  )

  return (
    <>
      <ul className="group spending-list">
        {top.map(row)}
        {others.length > 0 && (
          <li>
            <details className="spending-list__others">
              <summary className="spending-row spending-row--summary">
                <span className="spending-row__line">
                  <span className="spending-row__name">Otras ({others.length})</span>
                  <span className="spending-row__amount">{formatCents(othersCostCents)}</span>
                  <Icon
                    name="chevronDown"
                    size={16}
                    strokeWidth={2}
                    className="row__chevron spending-list__toggle"
                  />
                </span>
              </summary>
              <ul className="spending-list__nested">{others.map(row)}</ul>
            </details>
          </li>
        )}
      </ul>
      {unassignedRefundCents > 0 && (
        <p className="section__footer">
          Reembolsos sin asignar: −{formatCents(unassignedRefundCents)} (ya restados de lo que te
          costó).{' '}
          <Link className="link" to={`/movimientos?mes=${month}&tipo=reembolsos`}>
            Ver reembolsos
          </Link>
        </p>
      )}
    </>
  )
}
