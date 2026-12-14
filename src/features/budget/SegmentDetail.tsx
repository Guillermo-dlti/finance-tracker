import { Link } from 'react-router'
import type { BarSegment, CategoryCost, FixedSummary } from '../../lib/budget'
import { formatCents } from '../../lib/money'
import type { Category } from '../../lib/types'
import { UNASSIGNED_KEY } from './budgetSummary'

/** "Gastaste − te reembolsaron = te costó" for one category. */
function costEquation(c: Pick<CategoryCost, 'spentCents' | 'refundedCents' | 'costCents'>) {
  return c.refundedCents > 0
    ? `${formatCents(c.spentCents)} − ${formatCents(c.refundedCents)} = ${formatCents(c.costCents)}`
    : formatCents(c.costCents)
}

const share = (cents: number, budgetCents: number) =>
  budgetCents > 0 ? `${Math.round((cents * 100) / budgetCents)} % de lo que puedes gastar` : null

/** Detail of the selected segment of the budget bar. */
export function SegmentDetail({
  selected,
  segments,
  costs,
  unassignedRefundCents,
  fixed,
  budgetCents,
  leftCents,
  month,
  categoriesById,
}: {
  selected: string
  segments: BarSegment[]
  costs: CategoryCost[]
  unassignedRefundCents: number
  fixed: FixedSummary
  budgetCents: number
  leftCents: number
  month: string
  categoriesById: Map<string, Category>
}) {
  const name = (id: string) => {
    const c = categoriesById.get(id)
    return c ? `${c.icon} ${c.name}` : 'Sin categoría'
  }
  const costOf = (id: string) => costs.find((c) => c.categoryId === id)

  if (selected === UNASSIGNED_KEY) {
    return (
      <div className="segment-detail" role="status">
        <p>
          <strong>Reembolsos sin asignar: −{formatCents(unassignedRefundCents)}</strong>
        </p>
        <p className="muted">
          Ya están restados de lo que te costó el mes. Repártelos entre categorías en cada
          reembolso para verlos en su categoría.
        </p>
        <Link className="link" to={`/movimientos?mes=${month}&tipo=reembolsos`}>
          Ver reembolsos ›
        </Link>
      </div>
    )
  }

  const segment = segments.find((s) => s.key === selected)
  if (!segment) return null

  if (segment.kind === 'left') {
    return (
      <div className="segment-detail" role="status">
        <p>
          <strong>Te quedan {formatCents(Math.max(0, leftCents))}</strong>
        </p>
        <p className="muted">Lo que puedes gastar menos lo que te costó y los fijos por pagar.</p>
      </div>
    )
  }

  if (segment.kind === 'pending') {
    return (
      <div className="segment-detail" role="status">
        <p>
          <strong>Fijos por pagar: {formatCents(segment.cents)}</strong>
        </p>
        <ul className="segment-detail__list">
          {fixed.items
            .filter((i) => i.pendingCents > 0)
            .map((i) => (
              <li key={i.categoryId}>
                <span>{name(i.categoryId)}</span>
                <span>
                  {formatCents(i.plannedCents)} − {formatCents(i.costCents)} pagado ={' '}
                  {formatCents(i.pendingCents)}
                </span>
              </li>
            ))}
        </ul>
      </div>
    )
  }

  if (segment.kind === 'others') {
    return (
      <div className="segment-detail" role="status">
        <p>
          <strong>Otras categorías: {formatCents(segment.cents)} te costaron</strong>
        </p>
        <ul className="segment-detail__list">
          {segment.categoryIds.map((id) => (
            <li key={id}>
              <Link className="link" to={`/movimientos?mes=${month}&categoria=${id}`}>
                {name(id)}
              </Link>
              <span>{costEquation(costOf(id) ?? { spentCents: 0, refundedCents: 0, costCents: 0 })}</span>
            </li>
          ))}
        </ul>
      </div>
    )
  }

  const id = segment.categoryIds[0]
  const cost = costOf(id) ?? { spentCents: segment.cents, refundedCents: 0, costCents: segment.cents }
  const pctText = share(cost.costCents, budgetCents)
  return (
    <div className="segment-detail" role="status">
      <p>
        <strong>{name(id)}</strong>
      </p>
      <p className="segment-detail__equation">
        {cost.refundedCents > 0 ? (
          <>
            Gastaste {formatCents(cost.spentCents)} − te reembolsaron{' '}
            {formatCents(cost.refundedCents)} = <strong>te costó {formatCents(cost.costCents)}</strong>
          </>
        ) : (
          <>
            Te costó <strong>{formatCents(cost.costCents)}</strong>
          </>
        )}
      </p>
      {pctText && <p className="muted">{pctText}</p>}
      <Link className="link" to={`/movimientos?mes=${month}&categoria=${id}`}>
        Ver movimientos ›
      </Link>
    </div>
  )
}
