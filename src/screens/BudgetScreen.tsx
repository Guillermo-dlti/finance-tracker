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
  monthSums,
  percentUsed,
  stackedBar,
  yearOverview,
  type BudgetConfig,
  type MonthlyTotal,
} from '../lib/budget'
import { addMonths, monthOf, todayLocal } from '../lib/dates'
import { formatCents } from '../lib/money'
import { monthRing } from '../features/home/monthRing'
import { monthLabel } from '../features/transactions/budgetMonth'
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
  const current = monthOf(today)
  // One month for Resumen and Gráficas, in the URL: the tab opens
  // /presupuesto (the current month) and going back keeps the month.
  const month = monthParam(params.get('mes'), current)
  const past = month < current
  const config = useBudgetMonth(current)
  const range = useMonthRange()
  // The 6-month trend window only moves when the month leaves it.
  const [shownWindowEnd, setWindowEnd] = useState(month)
  const windowEnd = inTrendWindow(month, shownWindowEnd) ? shownWindowEnd : month
  // Gráficas' account filter (screen state, not the URL, as before).
  const [accountIds, setAccountIds] = useState<readonly string[]>([])
  const [filtering, setFiltering] = useState(false)
  const { accounts, categoriesById } = useLookups()
  const allAccounts = accounts.data ?? []
  // Archived accounts only while they are chosen.
  const accountChoices = allAccounts.filter((a) => !a.archived || accountIds.includes(a.id))
  const filters: Filters = { accountIds, categoryIds: [], kind: '' }
  const chips = filterChips(filters, allAccounts, (id) => categoriesById.get(id)?.name)

  function pickMonth(next: string) {
    setWindowEnd(inTrendWindow(next, windowEnd) ? windowEnd : next)
    const nextParams = new URLSearchParams(params)
    if (next === current) nextParams.delete('mes')
    else nextParams.set('mes', next)
    setParams(nextParams, { replace: true })
  }

  function pickView(next: View) {
    const nextParams = new URLSearchParams(params)
    if (next === 'graficas') nextParams.set('vista', next)
    else nextParams.delete('vista')
    setParams(nextParams, { replace: true })
  }

  return (
    <main className="screen">
      <LargeTitle
        title="Presupuesto"
        action={
          view === 'graficas' ? (
            <FilterButton count={activeCount(filters)} onClick={() => setFiltering(true)} />
          ) : (
            // A past month is read-only: only the current one is edited.
            !past &&
            config.data && (
              <Link to="/presupuesto/editar" className="pill">
                Editar
              </Link>
            )
          )
        }
      />

      <MonthStepper
        month={month}
        onChange={pickMonth}
        min={range.min}
        max={range.max}
        marks="budget"
      />
      {view === 'graficas' && (
        <FilterChips
          chips={chips}
          onRemove={(chip) => setAccountIds(removeChip(filters, chip).accountIds)}
        />
      )}

      <SegmentedControl label="Vista" options={VIEWS} value={view} onChange={pickView} />

      {view === 'graficas' ? (
        <BudgetCharts
          month={month}
          windowEnd={windowEnd}
          onSelectMonth={pickMonth}
          accountIds={accountIds}
        />
      ) : (
        <BudgetSummary month={month} today={today} />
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

/** The `mes` URL value, or the current month when it is missing, malformed or ahead of it. */
function monthParam(value: string | null, current: string): string {
  return value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && value < current ? value : current
}

function inTrendWindow(month: string, windowEnd: string): boolean {
  return month <= windowEnd && month >= addMonths(windowEnd, -(TREND_MONTHS - 1))
}

function BudgetSummary({ month, today }: { month: string; today: string }) {
  const current = monthOf(today)
  const past = month < current
  const year = Number(month.slice(0, 4))
  const config = useBudgetMonth(month)
  const yearConfigs = useBudgetYear(year)
  // The year's line counts the whole year, or up to today in the current one.
  const yearEnd = month.slice(0, 4) === current.slice(0, 4) ? current : `${year}-12`
  const totals = useMonthlyTotals(`${year}-01`, yearEnd)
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
  ) : !config.data && past ? (
    <PastWithoutBudget month={month} totals={totals.data!} categoriesById={categoriesById} />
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
      month={month}
      today={today}
      year={year}
    />
  )
}

/** A past month without a stored budget: what it cost, if anything. */
function PastWithoutBudget({
  month,
  totals,
  categoriesById,
}: {
  month: string
  totals: MonthlyTotal[]
  categoriesById: Map<string, Category>
}) {
  const sums = monthSums(totals, month)
  const costs = categoryCosts(totals, month)
  const hadSpending = sums.spentCents !== 0 || sums.refundCents !== 0
  return (
    <div className="stack reveal">
      <section className="group group--padded">
        <p>No tenías presupuesto en {monthLabel(month)} de {month.slice(0, 4)}.</p>
        {!hadSpending && <p className="muted">Tampoco hubo gastos ese mes.</p>}
      </section>
      {hadSpending && (
        <>
          <TitledSection title="Lo que te costó">
            <TicketLines
              lines={[
                { label: 'Gastaste', cents: sums.spentCents },
                { label: 'Te reembolsaron', cents: sums.refundCents, op: '−' },
                { label: 'Te costó', cents: sums.costCents, op: '=' },
              ]}
            />
          </TitledSection>
          <TitledSection title="En qué se fue">
            <SpendingList
              breakdown={categoryBreakdown(costs)}
              month={month}
              categoriesById={categoriesById}
            />
          </TitledSection>
        </>
      )}
    </div>
  )
}

function BudgetDetails({
  config,
  totals,
  yearConfigs,
  categoriesById,
  month,
  today,
  year,
}: {
  config: BudgetConfig
  totals: MonthlyTotal[]
  yearConfigs: BudgetConfig[]
  categoriesById: Map<string, Category>
  month: string
  today: string
  year: number
}) {
  const fixedIds = fixedCategoryIds(categoriesById, config)
  const ticket = budgetTicket(config, totals, month, fixedIds, today)
  const costs = categoryCosts(totals, month)
  const costByCategory = costMap(costs)
  const bar = stackedBar(costs, ticket.budgetCents, ticket.fixed.pendingCents)
  const overview = yearOverview(totals, yearConfigs, year, today)
  const limits = config.limits.filter((l) => !fixedIds.includes(l.categoryId))
  const name = (id: string) => categoriesById.get(id)?.name ?? 'Categoría'
  // A past month shows how it ended (the ring's past variant), without pace or per day.
  const ring = ticket.closed ? monthRing(ticket, month, today) : null
  const hero = ring?.result
    ? {
        label: ring.result.label,
        amountCents: ring.result.cents,
        over: ring.result.over,
        detail: ring.centerDetail,
      }
    : budgetHero(ticket)
  const savedVsGoal = ticket.savedCents - ticket.savingsGoalCents
  const committed = ticket.costCents + ticket.fixed.pendingCents

  return (
    <div className="stack reveal">
        <div className="budget-hero">
          <p className="hero-label">{hero.label}</p>
          <p className={`hero-number${hero.over ? ' over' : ''}`}>{formatCents(hero.amountCents)}</p>
          {hero.detail && <p className="hero-sub">{hero.detail}</p>}
          {!ticket.closed && ticket.level === 'warning' && (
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

        <TitledSection title={ticket.closed ? 'Lo que gastaste' : 'Lo que llevas'}>
          <TicketLines
            lines={[
              { label: 'Gastaste', cents: ticket.spentCents },
              { label: 'Te reembolsaron', cents: ticket.refundCents, op: '−' },
              { label: 'Te costó', cents: ticket.costCents, op: '=' },
              ticket.overCents > 0
                ? { label: 'Te pasaste por', cents: ticket.overCents, op: '=', tone: 'over' }
                : ticket.closed
                  ? { label: 'Ahorraste', cents: ticket.leftCents, op: '=', tone: 'accent' }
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
              <span className="savings__goal muted">
                {ticket.closed ? 'te faltaron' : 'te faltan'} {formatCents(-savedVsGoal)}
              </span>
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
            to={`/presupuesto?vista=graficas${month === monthOf(today) ? '' : `&mes=${month}`}`}
            title={
              <>
                En {year} {String(year) === today.slice(0, 4) ? 'llevas' : 'ahorraste'} <strong>{formatCents(overview.totalSavingsCents)}</strong> ahorrado
                · meta {formatCents(overview.totalGoalCents)}
              </>
            }
          />
        </GroupedSection>
    </div>
  )
}

/** A small-caps header over content that draws its own card. */
