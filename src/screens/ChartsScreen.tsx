import { useState } from 'react'
import { QueryState } from '../components/QueryState'
import { useLookups } from '../data/lookups'
import { useMonthlyTotals } from '../data/totals'
import { CategoryBars } from '../features/charts/CategoryBars'
import { TrendChart } from '../features/charts/TrendChart'
import { spendingByCategory, trend, uncategorizedRefunds } from '../lib/budget'
import { addMonths, currentMonth, formatMonth } from '../lib/dates'
import { formatCents } from '../lib/money'

const TREND_MONTHS = 6

export function ChartsScreen() {
  const thisMonth = currentMonth()
  const [month, setMonth] = useState(thisMonth)
  // Last month of the trend window. Tapping a bar only selects a month inside
  // the window; the picker moves the window when it leaves it.
  const [windowEnd, setWindowEnd] = useState(thisMonth)
  const [accountId, setAccountId] = useState('')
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
              Gasto por categoría
            </h2>
            <CategoryBars
              data={spendingByCategory(totals.data, month, account)}
              categoriesById={categoriesById}
            />
            {uncategorizedRefunds(totals.data, month, account) > 0 && (
              <p className="muted">
                Reembolsos sin categoría: −
                {formatCents(uncategorizedRefunds(totals.data, month, account))}
              </p>
            )}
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
