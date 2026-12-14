import { useState } from 'react'
import { QueryState } from '../components/QueryState'
import { useLookups } from '../data/lookups'
import { useMonthlyTotals } from '../data/totals'
import { CategoryBars } from '../features/charts/CategoryBars'
import { CHART_MODE_LABELS, type ChartMode } from '../features/charts/chartModes'
import { TrendChart } from '../features/charts/TrendChart'
import { categoryCosts, monthSums, trend } from '../lib/budget'
import { addMonths, currentMonth, formatMonth } from '../lib/dates'
import { formatCents } from '../lib/money'

const TREND_MONTHS = 6
const MODES: ChartMode[] = ['cost', 'spent', 'refunds']

export function ChartsScreen() {
  const thisMonth = currentMonth()
  const [month, setMonth] = useState(thisMonth)
  // Last month of the trend window. Tapping a bar only selects a month inside
  // the window; the picker moves the window when it leaves it.
  const [windowEnd, setWindowEnd] = useState(thisMonth)
  const [accountId, setAccountId] = useState('')
  const [mode, setMode] = useState<ChartMode>('cost')
  const { accounts, categoriesById } = useLookups()
  const windowStart = addMonths(windowEnd, -(TREND_MONTHS - 1))
  const totals = useMonthlyTotals(windowStart, windowEnd)

  function pickMonth(next: string) {
    setMonth(next)
    if (next > windowEnd || next < windowStart) setWindowEnd(next)
  }

  const account = accountId || undefined
  const activeAccounts = (accounts.data ?? []).filter((a) => !a.archived || a.id === accountId)

  return (
    <main className="screen">
      <h1 className="screen__title">Gráficas</h1>

      <div className="filters">
        <div className="month-picker">
          <button
            type="button"
            className="icon-button"
            aria-label="Mes anterior"
            onClick={() => pickMonth(addMonths(month, -1))}
          >
            ‹
          </button>
          <span className="month-picker__label" aria-live="polite">
            {formatMonth(month)}
          </span>
          <button
            type="button"
            className="icon-button"
            aria-label="Mes siguiente"
            disabled={month >= thisMonth}
            onClick={() => pickMonth(addMonths(month, 1))}
          >
            ›
          </button>
        </div>
        <select
          className="field__input"
          aria-label="Cuenta"
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
        >
          <option value="">Todas las cuentas</option>
          {activeAccounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>

      {totals.isPending || totals.error ? (
        <QueryState error={totals.error} onRetry={() => totals.refetch()} />
      ) : (
        <>
          <section className="card" aria-labelledby="by-category-title">
            <h2 id="by-category-title" className="card__title">
              Por categoría
            </h2>
            <div className="segmented" role="group" aria-label="Qué mostrar">
              {MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`segmented__item${mode === m ? ' segmented__item--active' : ''}`}
                  aria-pressed={mode === m}
                  onClick={() => setMode(m)}
                >
                  {CHART_MODE_LABELS[m]}
                </button>
              ))}
            </div>
            {mode === 'cost' && (
              <p className="chart-key" aria-hidden="true">
                <span className="chart-key__item chart-key__item--paid">Pagaste tú</span>
                <span className="chart-key__item chart-key__item--refunded">Te reembolsaron</span>
              </p>
            )}
            <CategoryBars
              mode={mode}
              costs={categoryCosts(totals.data, month, account)}
              categoriesById={categoriesById}
            />
            <MonthEquation sums={monthSums(totals.data, month, account)} />
          </section>

          <section className="card" aria-labelledby="trend-title">
            <h2 id="trend-title" className="card__title">
              Tendencia de {TREND_MONTHS} meses
            </h2>
            <TrendChart
              data={trend(totals.data, windowEnd, TREND_MONTHS, account)}
              selected={month}
              onSelect={setMonth}
            />
          </section>
        </>
      )}
    </main>
  )
}

/** The month in the three terms: gastaste − te reembolsaron = te costó. */
function MonthEquation({ sums }: { sums: ReturnType<typeof monthSums> }) {
  return (
    <p className="month-equation">
      <span className="muted">Gastaste</span> {formatCents(sums.spentCents)} −{' '}
      <span className="muted">te reembolsaron</span> {formatCents(sums.refundCents)} ={' '}
      <span className="muted">te costó</span> <strong>{formatCents(sums.costCents)}</strong>
    </p>
  )
}
