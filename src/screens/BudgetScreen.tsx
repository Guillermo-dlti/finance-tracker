import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { GroupedSection, TitledSection } from '../components/GroupedSection'
import { ListRow } from '../components/ListRow'
import { ProgressBar } from '../components/ProgressBar'
import { QueryState } from '../components/QueryState'
import { LargeTitle } from '../components/LargeTitle'
import { MonthStepper } from '../components/MonthStepper'
import {
  activeCount,
  filterChips,
  removeChip,
  toggleId,
  type Filters,
} from '../features/filters/filters'
import {
  AccountChoices,
  FilterButton,
  FilterChips,
  FilterSection,
  FilterSheet,
} from '../features/filters/FilterSheet'
import { SegmentedControl } from '../components/SegmentedControl'
import { useBudgetMonth, useBudgetYear } from '../data/budget'
import { useLookups } from '../data/lookups'
import { useMonthlyTotals, useMonthRange } from '../data/totals'
import { BudgetCharts, TREND_MONTHS } from '../features/charts/BudgetCharts'
import { SpendingList } from '../features/budget/SpendingList'
import { StackedBudgetBar } from '../features/budget/StackedBudgetBar'
import { TicketLines } from '../features/budget/TicketLines'
import { barLabel, fixedCategoryIds } from '../features/budget/budgetSummary'
import { budgetHero, budgetWarning, fixedStatus } from '../features/budget/budgetText'
import {
  budgetLevel,
  budgetTicket,
  categoryBreakdown,
  categoryCosts,
  costMap,
  percentUsed,
  stackedBar,
  yearOverview,
  type BudgetConfig,
  type MonthlyTotal,
} from '../lib/budget'
import { addMonths, monthOf, todayLocal } from '../lib/dates'
import { formatCents } from '../lib/money'
import type { Category } from '../lib/types'

type View = 'resumen' | 'graficas'

const VIEWS: { value: View; label: string }[] = [
  { value: 'resumen', label: 'Resumen' },
  { value: 'graficas', label: 'Gráficas' },
]

export function BudgetScreen() {
  const [params, setParams] = useSearchParams()
  const view: View = params.get('vista') === 'graficas' ? 'graficas' : 'resumen'
  const today = todayLocal()
  const month = monthOf(today)
  const config = useBudgetMonth(month)
  const range = useMonthRange()
  // Gráficas can show any month; Resumen only the current one. The chart's
  // month lives here so the stepper under the title can move it.
  const [chart, setChart] = useState({ month, windowEnd: month })
  // Gráficas' account filter (screen state, not the URL, as before).
  const [accountIds, setAccountIds] = useState<readonly string[]>([])
  const [filtering, setFiltering] = useState(false)
  const { accounts, categoriesById } = useLookups()
  const allAccounts = accounts.data ?? []
  // Archived accounts only while they are chosen.
  const accountChoices = allAccounts.filter((a) => !a.archived || accountIds.includes(a.id))
  const filters: Filters = { accountIds, categoryIds: [], kind: '' }
  const chips = filterChips(filters, allAccounts, (id) => categoriesById.get(id)?.name)

  function pickChartMonth(next: string) {
    setChart(({ windowEnd }) => {
      // The trend window only moves when the month leaves it.
      const inWindow = next <= windowEnd && next >= addMonths(windowEnd, -(TREND_MONTHS - 1))
      return { month: next, windowEnd: inWindow ? windowEnd : next }
    })
  }

  return (
    <main className="screen">
      <LargeTitle
        title="Presupuesto"
        action={
          view === 'graficas' ? (
            <FilterButton count={activeCount(filters)} onClick={() => setFiltering(true)} />
          ) : (
            config.data && (
              <Link to="/presupuesto/editar" className="pill">
                Editar
              </Link>
            )
          )
        }
      />

      {view === 'graficas' ? (
        <>
          <MonthStepper
            month={chart.month}
            onChange={pickChartMonth}
            min={range.min}
            max={range.max}
            marks="budget"
          />
          <FilterChips
            chips={chips}
            onRemove={(chip) => setAccountIds(removeChip(filters, chip).accountIds)}
          />
        </>
      ) : (
        <MonthStepper month={month} onChange={() => {}} min={month} max={month} />
      )}

      <SegmentedControl
        label="Vista"
        options={VIEWS}
        value={view}
        onChange={(v) => setParams(v === 'graficas' ? { vista: v } : {}, { replace: true })}
      />

      {view === 'graficas' ? (
        <BudgetCharts
          month={chart.month}
          windowEnd={chart.windowEnd}
          onSelectMonth={(m) => setChart((c) => ({ ...c, month: m }))}
          accountIds={accountIds}
        />
      ) : (
        <BudgetSummary today={today} />
      )}

      <FilterSheet
        open={filtering}
        onClose={() => setFiltering(false)}
        onClear={() => setAccountIds([])}
        canClear={accountIds.length > 0}
      >
        <FilterSection title="Cuentas">
          <AccountChoices
            accounts={accountChoices}
            selected={accountIds}
            onToggle={(id) => setAccountIds(toggleId(accountIds, id))}
          />
        </FilterSection>
      </FilterSheet>
    </main>
  )
}

function BudgetSummary({ today }: { today: string }) {
  const month = monthOf(today)
  const year = Number(month.slice(0, 4))
  const config = useBudgetMonth(month)
  const yearConfigs = useBudgetYear(year)
  const totals = useMonthlyTotals(`${year}-01`, month)
  const { categoriesById } = useLookups()

  const queries = [config, yearConfigs, totals]
  const failed = queries.find((q) => q.error)
  const loading = queries.some((q) => q.isPending)

  return failed || loading ? (
    <QueryState
      skeleton="hero"
      error={failed?.error}
      onRetry={() => queries.forEach((q) => q.refetch())}
    />
  ) : !config.data ? (
    <section className="group group--padded">
      <p>Aún no tienes presupuesto. Captura tus ingresos del mes y cuánto quieres ahorrar.</p>
      <Link to="/presupuesto/editar" className="button button--primary">
        Configurar presupuesto
      </Link>
    </section>
  ) : (
    <BudgetDetails
      config={config.data}
      totals={totals.data!}
      yearConfigs={yearConfigs.data!}
      categoriesById={categoriesById}
      today={today}
      year={year}
    />
  )
}

function BudgetDetails({
  config,
  totals,
  yearConfigs,
  categoriesById,
  today,
  year,
}: {
  config: BudgetConfig
  totals: MonthlyTotal[]
  yearConfigs: BudgetConfig[]
  categoriesById: Map<string, Category>
  today: string
  year: number
}) {
  const month = monthOf(today)
  const fixedIds = fixedCategoryIds(categoriesById, config)
  const ticket = budgetTicket(config, totals, month, fixedIds, today)
  const costs = categoryCosts(totals, month)
  const costByCategory = costMap(costs)
  const bar = stackedBar(costs, ticket.budgetCents, ticket.fixed.pendingCents)
  const overview = yearOverview(totals, yearConfigs, year, today)
  const limits = config.limits.filter((l) => !fixedIds.includes(l.categoryId))
  const name = (id: string) => categoriesById.get(id)?.name ?? 'Categoría'
  const hero = budgetHero(ticket)
  const savedVsGoal = ticket.savedCents - ticket.savingsGoalCents
  const committed = ticket.costCents + ticket.fixed.pendingCents

  return (
    <div className="stack reveal">
        <div className="budget-hero">
          <p className="hero-label">{hero.label}</p>
          <p className={`hero-number${hero.over ? ' over' : ''}`}>{formatCents(hero.amountCents)}</p>
          {hero.detail && <p className="hero-sub">{hero.detail}</p>}
          {ticket.level === 'warning' && (
            <p className="hero-sub">
              Llevas el {percentUsed(committed, ticket.budgetCents)} % de lo que puedes gastar.
            </p>
          )}
          <StackedBudgetBar
            bar={bar}
            costByCategory={costByCategory}
            pendingCents={ticket.fixed.pendingCents}
            categoriesById={categoriesById}
            label={barLabel(ticket)}
          />
        </div>

        <TitledSection title="Cuánto puedes gastar">
          <TicketLines
            lines={[
              { label: 'Ingresos planeados', cents: ticket.plannedIncomeCents },
              { label: `Ahorro (${ticket.savingsPct} %)`, cents: ticket.savingsGoalCents, op: '−' },
              { label: 'Puedes gastar', cents: ticket.budgetCents, op: '=' },
            ]}
          />
        </TitledSection>

        <TitledSection title="Lo que llevas">
          <TicketLines
            lines={[
              { label: 'Gastaste', cents: ticket.spentCents },
              { label: 'Te reembolsaron', cents: ticket.refundCents, op: '−' },
              { label: 'Te costó', cents: ticket.costCents, op: '=' },
              ticket.overCents > 0
                ? { label: 'Te pasaste por', cents: ticket.overCents, op: '=', tone: 'over' }
                : ticket.leftCents < 0
                  ? { label: 'Con los fijos te faltan', cents: -ticket.leftCents, op: '=' }
                  : { label: 'Te quedan', cents: ticket.leftCents, op: '=', tone: 'accent' },
            ]}
          />
        </TitledSection>

        {fixedIds.length > 0 && (
          <GroupedSection title="Gastos fijos">
            {ticket.fixed.items.map((item) => (
              <ListRow
                key={item.categoryId}
                title={name(item.categoryId)}
                subtitle={fixedStatus(item)}
                value={formatCents(item.reservedCents)}
                valueClassName={item.reservedCents === 0 ? 'muted' : undefined}
              />
            ))}
            <ListRow
              className="row--result"
              title="Libre para lo demás"
              value={formatCents(ticket.freeCents)}
            />
          </GroupedSection>
        )}

        <TitledSection title="En qué se fue">
          <SpendingList
            breakdown={categoryBreakdown(costs)}
            month={month}
            categoriesById={categoriesById}
          />
        </TitledSection>

        <GroupedSection title="Ahorro del mes" padded>
          <div className="savings__line">
            <span className="savings__amount">{formatCents(ticket.savedCents)}</span>
            {savedVsGoal >= 0 ? (
              <span className="savings__goal amount--income">
                +{formatCents(savedVsGoal)} sobre tu meta
              </span>
            ) : (
              <span className="savings__goal muted">te faltan {formatCents(-savedVsGoal)}</span>
            )}
          </div>
          <ProgressBar
            value={Math.max(0, ticket.savedCents)}
            max={ticket.savingsGoalCents}
            label="Ahorro del mes"
            valueText={`${formatCents(ticket.savedCents)} de ${formatCents(ticket.savingsGoalCents)}`}
          />
          <p className="savings__note">
            Meta {formatCents(ticket.savingsGoalCents)} ({ticket.savingsPct} %) · ingresos{' '}
            {formatCents(ticket.incomeCents)} − te costó {formatCents(ticket.costCents)}
          </p>
        </GroupedSection>

        {limits.length > 0 && (
          <GroupedSection title="Límites por categoría" as="ul">
            {limits.map((limit) => {
              const spent = costByCategory.get(limit.categoryId) ?? 0
              const warning = budgetWarning(spent, limit.limitCents)
              const level = budgetLevel(spent, limit.limitCents)
              return (
                <li key={limit.categoryId} className="limit-row">
                  <div className="limit-row__line">
                    <span>{name(limit.categoryId)}</span>
                    <span className="limit-row__amounts">
                      {formatCents(spent)}
                      <span className="muted"> de {formatCents(limit.limitCents)}</span>
                    </span>
                  </div>
                  <ProgressBar
                    value={spent}
                    max={limit.limitCents}
                    level={level === 'over' && spent > limit.limitCents ? 'over' : 'ok'}
                    label={`Te costó ${name(limit.categoryId)}`}
                    valueText={`${formatCents(spent)} de ${formatCents(limit.limitCents)}`}
                  />
                  {warning && (
                    <p className={`limit-row__warning${spent > limit.limitCents ? ' over' : ''}`}>
                      {warning}
                    </p>
                  )}
                </li>
              )
            })}
          </GroupedSection>
        )}

        <GroupedSection>
          <ListRow
            className="row--wrap"
            to="/presupuesto?vista=graficas"
            title={
              <>
                En {year} llevas <strong>{formatCents(overview.totalSavingsCents)}</strong> ahorrado
                · meta {formatCents(overview.totalGoalCents)}
              </>
            }
          />
        </GroupedSection>
    </div>
  )
}

/** A small-caps header over content that draws its own card. */
