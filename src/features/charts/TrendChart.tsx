import type { TrendPoint } from '../../lib/budget'
import { formatMonth } from '../../lib/dates'
import { formatCents } from '../../lib/money'

const shortMonth = new Intl.DateTimeFormat('es-MX', { month: 'short' })

function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  const label = shortMonth.format(new Date(y, m - 1, 1)).replace('.', '')
  return label.charAt(0).toUpperCase() + label.slice(1)
}

/**
 * Grouped bars of income and "te costó" (spending minus refunds) per month,
 * on one scale from a gray baseline. Each month is a button: tapping it
 * selects the month and shows its amounts below (no floating tooltip, which
 * is awkward on touch).
 */
export function TrendChart({
  data,
  selected,
  onSelect,
}: {
  data: TrendPoint[]
  selected: string
  onSelect: (month: string) => void
}) {
  const max = Math.max(1, ...data.flatMap((p) => [p.incomeCents, p.costCents]))
  const height = (cents: number) => `${(Math.max(0, cents) / max) * 100}%`
  const point = data.find((p) => p.month === selected)

  return (
    <div className="trend">
      <div className="trend__chart" role="group" aria-label="Elegir mes">
        {data.map((p) => {
          const active = p.month === selected
          return (
            <button
              key={p.month}
              type="button"
              className={`trend__month${active ? ' trend__month--active' : ''}`}
              aria-pressed={active}
              aria-label={`${formatMonth(p.month)}: ingresos ${formatCents(p.incomeCents)}, te costó ${formatCents(p.costCents)}`}
              onClick={() => onSelect(p.month)}
            >
              <span className="trend__bars" aria-hidden="true">
                <span className="trend__bar trend__bar--income" style={{ height: height(p.incomeCents) }} />
                <span className="trend__bar trend__bar--cost" style={{ height: height(p.costCents) }} />
              </span>
              <span className="trend__label" aria-hidden="true">
                {monthLabel(p.month)}
              </span>
            </button>
          )
        })}
      </div>

      <div className="chart-legend" aria-hidden="true">
        <span className="chart-legend__key chart-legend__key--income">Ingresos</span>
        <span className="chart-legend__key chart-legend__key--cost">Te costó</span>
      </div>

      {point && (
        <dl className="trend__detail" aria-live="polite">
          <div>
            <dt>Ingresos</dt>
            <dd className="amount--income">{formatCents(point.incomeCents)}</dd>
          </div>
          <div>
            <dt>Te costó</dt>
            <dd>{formatCents(point.costCents)}</dd>
          </div>
          <div>
            <dt>Balance</dt>
            <dd>{formatCents(point.incomeCents - point.costCents)}</dd>
          </div>
        </dl>
      )}
    </div>
  )
}
