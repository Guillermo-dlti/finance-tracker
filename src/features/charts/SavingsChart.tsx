import type { CSSProperties } from 'react'
import type { YearRow } from '../../lib/budget'
import { savingsScale } from './savingsScale'
import { formatMonth } from '../../lib/dates'
import { formatCents } from '../../lib/money'

const shortMonth = new Intl.DateTimeFormat('es-MX', { month: 'narrow' })

/** "E", "F", "M"…: twelve columns only fit the initial. */
function monthInitial(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return shortMonth.format(new Date(y, m - 1, 1)).toUpperCase()
}

/** "ahorraste $X", or for a month that lost money "gastaste $X más de lo que entró". */
function savedText(cents: number): [string, string, string] {
  return cents < 0
    ? ['gastaste ', formatCents(-cents), ' más de lo que entró']
    : ['ahorraste ', formatCents(cents), '']
}

/**
 * Savings of each month of the year (bars from a baseline at zero; a month
 * that lost money goes below it) against that month's goal (a dashed mark;
 * months without a budget have none). The month in progress is striped.
 * Each month is a button: tapping it shows its amounts below, as in the
 * trend chart.
 */
export function SavingsChart({
  rows,
  selected,
  onSelect,
}: {
  rows: YearRow[]
  selected: string
  onSelect: (month: string) => void
}) {
  const { min, max } = savingsScale(rows)
  const range = max - min
  const pct = (cents: number) => `${((cents - min) / range) * 100}%`
  const row = rows.find((r) => r.month === selected)

  return (
    <div className="savings-chart">
      <div
        className="savings-chart__plot"
        role="group"
        aria-label="Elegir mes"
        style={{ '--zero': pct(0) } as CSSProperties}
      >
        {rows.map((r) => {
          const active = r.month === selected
          const negative = r.savingsCents < 0
          const bar: CSSProperties = {
            bottom: pct(Math.min(0, r.savingsCents)),
            height: `${(Math.abs(r.savingsCents) / range) * 100}%`,
          }
          return (
            <button
              key={r.month}
              type="button"
              className={`savings-chart__month${active ? ' savings-chart__month--active' : ''}`}
              aria-pressed={active}
              aria-label={`${formatMonth(r.month)}${r.inProgress ? ' (en curso)' : ''}: ${savedText(r.savingsCents).join('')}${r.goalCents === null ? ', sin meta' : `, meta ${formatCents(r.goalCents)}`}`}
              onClick={() => onSelect(r.month)}
            >
              <span className="savings-chart__area" aria-hidden="true">
                {r.savingsCents !== 0 && (
                  <span
                    className={[
                      'savings-chart__bar',
                      negative && 'savings-chart__bar--negative',
                      r.inProgress && 'savings-chart__bar--progress',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={bar}
                  />
                )}
                {r.goalCents !== null && (
                  <span className="savings-chart__goal" style={{ bottom: pct(r.goalCents) }} />
                )}
              </span>
              <span className="savings-chart__label" aria-hidden="true">
                {monthInitial(r.month)}
              </span>
            </button>
          )
        })}
      </div>

      <div className="chart-legend" aria-hidden="true">
        <span className="chart-legend__key chart-legend__key--income">Ahorro</span>
        <span className="chart-legend__key chart-legend__key--goal">Meta</span>
        {rows.some((r) => r.inProgress) && (
          <span className="chart-legend__key chart-legend__key--progress">En curso</span>
        )}
      </div>

      {row && (
        <p className="savings-chart__detail" aria-live="polite">
          <span className="savings-chart__detail-month">
            {formatMonth(row.month)}
            {row.inProgress ? ' · en curso' : ''}
          </span>
          <span className="savings-chart__detail-text">
            {savedText(row.savingsCents)[0]}
            <strong>{savedText(row.savingsCents)[1]}</strong>
            {savedText(row.savingsCents)[2]}
            {row.goalCents === null ? ' · sin meta' : ` · meta ${formatCents(row.goalCents)}`}
          </span>
        </p>
      )}
    </div>
  )
}
