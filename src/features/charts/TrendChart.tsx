import type { TrendPoint } from '../../lib/budget'
import { formatCents } from '../../lib/money'

const shortMonth = new Intl.DateTimeFormat('es-MX', { month: 'short' })

function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return shortMonth.format(new Date(y, m - 1, 1)).replace('.', '')
}

const HEIGHT = 120
const GROUP = 40
const BAR = 14

/**
 * Grouped bars of income and "te costó" (spending minus refunds) per month.
 * Tapping a month selects it and shows its amounts below; no floating tooltip
 * (awkward on touch).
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
  const width = data.length * GROUP
  const point = data.find((p) => p.month === selected)
  const h = (cents: number) => (Math.max(0, cents) / max) * HEIGHT

  return (
    <div className="trend">
      <svg
        className="trend__chart"
        viewBox={`0 0 ${width} ${HEIGHT}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {data.map((p, i) => {
          const x = i * GROUP + (GROUP - BAR * 2 - 2) / 2
          const active = p.month === selected
          return (
            <g key={p.month} opacity={active ? 1 : 0.45} onClick={() => onSelect(p.month)}>
              <rect x={i * GROUP} y={0} width={GROUP} height={HEIGHT} fill="transparent" />
              <rect
                className="trend__income"
                x={x}
                y={HEIGHT - h(p.incomeCents)}
                width={BAR}
                height={h(p.incomeCents)}
                rx={2}
              />
              <rect
                className="trend__expense"
                x={x + BAR + 2}
                y={HEIGHT - h(p.costCents)}
                width={BAR}
                height={h(p.costCents)}
                rx={2}
              />
            </g>
          )
        })}
      </svg>
      <div className="trend__months" role="group" aria-label="Elegir mes">
        {data.map((p) => (
          <button
            key={p.month}
            type="button"
            className={`trend__month${p.month === selected ? ' trend__month--active' : ''}`}
            aria-pressed={p.month === selected}
            aria-label={`${monthLabel(p.month)}: ingresos ${formatCents(p.incomeCents)}, te costó ${formatCents(p.costCents)}`}
            onClick={() => onSelect(p.month)}
          >
            {monthLabel(p.month)}
          </button>
        ))}
      </div>
      <div className="trend__legend" aria-hidden="true">
        <span className="trend__key trend__key--income">Ingresos</span>
        <span className="trend__key trend__key--expense">Te costó</span>
      </div>
      {point && (
        <dl className="summary">
          <div>
            <dt>Ingresos</dt>
            <dd className="amount--income">{formatCents(point.incomeCents)}</dd>
          </div>
          <div>
            <dt>Te costó</dt>
            <dd className="amount--expense">{formatCents(point.costCents)}</dd>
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
