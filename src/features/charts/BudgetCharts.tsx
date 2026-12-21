import { useState } from 'react'
import { SegmentedControl } from '../../components/SegmentedControl'
import { GroupedSection, TitledSection } from '../../components/GroupedSection'
import { MonthPill, PillSelect } from '../../components/PillSelect'
import { QueryState } from '../../components/QueryState'
import { useLookups } from '../../data/lookups'
import { useBudgetYear } from '../../data/budget'
import { useMonthlyTotals } from '../../data/totals'
import { TicketLines } from '../budget/TicketLines'
import { CategoryBars } from './CategoryBars'
import { CHART_MODE_LABELS, type ChartMode } from './chartModes'
import { SavingsChart } from './SavingsChart'
import { TrendChart } from './TrendChart'
import { categoryCosts, monthSums, trend, yearOverview } from '../../lib/budget'
import { addMonths, currentMonth, todayLocal } from '../../lib/dates'

const TREND_MONTHS = 6
const MODE_OPTIONS = (['cost', 'spent', 'refunds'] as const).map((value) => ({
  value,
  label: CHART_MODE_LABELS[value],
}))

/** The "Gráficas" segment of the Budget screen. */
export function BudgetCharts() {
  const thisMonth = currentMonth()
  const [month, setMonth] = useState(thisMonth)
  // Last month of the trend window. Tapping a bar only selects a month inside
  // the window; the picker moves the window when it leaves it.
  const [windowEnd, setWindowEnd] = useState(thisMonth)
  const [accountId, setAccountId] = useState('')
  const [mode, setMode] = useState<ChartMode>('cost')
  const { accounts, accountsById, categoriesById } = useLookups()
  const windowStart = addMonths(windowEnd, -(TREND_MONTHS - 1))
  const totals = useMonthlyTotals(windowStart, windowEnd)

  function pickMonth(next: string) {
    // The native picker sends "" when cleared: go back to this month.
    const value = next || thisMonth
    setMonth(value)
    if (value > windowEnd || value < windowStart) setWindowEnd(value)
  }

  const account = accountId || undefined
  const activeAccounts = (accounts.data ?? []).filter((a) => !a.archived || a.id === accountId)
  const accountName = accountId ? accountsById.get(accountId)?.name : undefined

  return (
    <>
      <div className="pill-row">
        <MonthPill month={month} onChange={pickMonth} />
        <PillSelect
          label="Cuenta"
          text={accountName ?? 'Todas las cuentas'}
          value={accountId}
          onChange={setAccountId}
        >
          <option value="">Todas las cuentas</option>
          {activeAccounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </PillSelect>
      </div>

      <SegmentedControl label="Qué mostrar" options={MODE_OPTIONS} value={mode} onChange={setMode} />

      {totals.isPending || totals.error ? (
        <QueryState skeleton="chart" error={totals.error} onRetry={() => totals.refetch()} />
      ) : (
        <div className="stack reveal">
            <GroupedSection title="Por categoría" padded>
              <CategoryBars
                mode={mode}
                costs={categoryCosts(totals.data, month, account)}
                categoriesById={categoriesById}
              />
              {mode === 'cost' && (
                <div className="chart-legend" aria-hidden="true">
                  <span className="chart-legend__key chart-legend__key--cost">Te costó</span>
                  <span className="chart-legend__key chart-legend__key--refunded">Reembolsado</span>
                </div>
              )}
            </GroupedSection>

            <MonthEquation sums={monthSums(totals.data, month, account)} />

            <GroupedSection title={`Últimos ${TREND_MONTHS} meses`} padded>
              <TrendChart
                data={trend(totals.data, windowEnd, TREND_MONTHS, account)}
                selected={month}
                onSelect={setMonth}
              />
            </GroupedSection>
        </div>
      )}

      <YearSavings />
    </>
  )
}

/** Savings per month of the current year against each month's goal. */
function YearSavings() {
  const today = todayLocal()
  const thisMonth = today.slice(0, 7)
  const year = Number(thisMonth.slice(0, 4))
  const configs = useBudgetYear(year)
  const totals = useMonthlyTotals(`${year}-01`, thisMonth)
  const [selected, setSelected] = useState(thisMonth)

  if (configs.isPending || totals.isPending || configs.error || totals.error) {
    return (
      <QueryState
        skeleton="chart"
        error={configs.error ?? totals.error}
        onRetry={() => {
          configs.refetch()
          totals.refetch()
        }}
      />
    )
  }
  const overview = yearOverview(totals.data, configs.data, year, today)
  return (
    <GroupedSection title={`Ahorro en ${year}`} padded>
      <SavingsChart rows={overview.rows} selected={selected} onSelect={setSelected} />
    </GroupedSection>
  )
}

/** The month in the three terms: gastaste − te reembolsaron = te costó. */
function MonthEquation({ sums }: { sums: ReturnType<typeof monthSums> }) {
  return (
    <TitledSection title="La cuenta del mes">
      <TicketLines
        lines={[
          { label: 'Gastaste', cents: sums.spentCents },
          { label: 'Te reembolsaron', cents: sums.refundCents, op: '−' },
          { label: 'Te costó', cents: sums.costCents, op: '=' },
        ]}
      />
    </TitledSection>
  )
}
