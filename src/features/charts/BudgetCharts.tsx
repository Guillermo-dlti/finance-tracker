import { useState } from 'react'
import { SegmentedControl } from '../../components/SegmentedControl'
import { GroupedSection, TitledSection } from '../../components/GroupedSection'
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
import { addMonths, todayLocal } from '../../lib/dates'

export const TREND_MONTHS = 6
const MODE_OPTIONS = (['cost', 'spent', 'refunds'] as const).map((value) => ({
  value,
  label: CHART_MODE_LABELS[value],
}))

/**
 * The "Gráficas" segment of the Budget screen. The month comes from the
 * stepper under the title; tapping a trend bar selects a month inside the
 * window (`windowEnd` is its last month) without moving it.
 */
export function BudgetCharts({
  month,
  windowEnd,
  onSelectMonth,
  accountIds,
}: {
  month: string
  windowEnd: string
  onSelectMonth: (month: string) => void
  /** Accounts to count; empty for all of them. */
  accountIds: readonly string[]
}) {
  const [mode, setMode] = useState<ChartMode>('cost')
  const { categoriesById } = useLookups()
  const windowStart = addMonths(windowEnd, -(TREND_MONTHS - 1))
  const totals = useMonthlyTotals(windowStart, windowEnd)

  // Only the chosen accounts count, if any.
  const rows =
    accountIds.length === 0
      ? (totals.data ?? [])
      : (totals.data ?? []).filter((t) => accountIds.includes(t.accountId))

  return (
    <>
      <SegmentedControl label="Qué mostrar" options={MODE_OPTIONS} value={mode} onChange={setMode} />

      {totals.isPending || totals.error ? (
        <QueryState skeleton="chart" error={totals.error} onRetry={() => totals.refetch()} />
      ) : (
        <div className="stack reveal">
            <GroupedSection title="Por categoría" padded>
              <CategoryBars
                mode={mode}
                costs={categoryCosts(rows, month)}
                categoriesById={categoriesById}
              />
              {mode === 'cost' && (
                <div className="chart-legend" aria-hidden="true">
                  <span className="chart-legend__key chart-legend__key--cost">Te costó</span>
                  <span className="chart-legend__key chart-legend__key--refunded">Reembolsado</span>
                </div>
              )}
            </GroupedSection>

            <MonthEquation sums={monthSums(rows, month)} />

            <GroupedSection title={`Últimos ${TREND_MONTHS} meses`} padded>
              <TrendChart
                data={trend(rows, windowEnd, TREND_MONTHS)}
                selected={month}
                onSelect={onSelectMonth}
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
