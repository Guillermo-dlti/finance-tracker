import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { GroupedSection, TitledSection } from '../components/GroupedSection'
import { ListRow } from '../components/ListRow'
import { ProgressBar } from '../components/ProgressBar'
import { QueryState } from '../components/QueryState'
import { LargeTitle } from '../components/LargeTitle'
import { SegmentedControl } from '../components/SegmentedControl'
import { useBudgetMonth, useBudgetYear } from '../data/budget'
import { useLookups } from '../data/lookups'
import { useMonthlyTotals } from '../data/totals'
import { BudgetCharts } from '../features/charts/BudgetCharts'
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
import { formatMonth, monthOf, todayLocal } from '../lib/dates'
import { formatCents } from '../lib/money'
import type { Category } from '../lib/types'

const shortMonth = new Intl.DateTimeFormat('es-MX', { month: 'short' })

function monthAbbr(month: string): string {
  const [y, m] = month.split('-').map(Number)
  const text = shortMonth.format(new Date(y, m - 1, 1)).replace('.', '')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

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

  return (
    <main className="screen">
      <LargeTitle
        title="Presupuesto"
        subtitle={formatMonth(month)}
        action={
          view === 'resumen' &&
          config.data && (
            <Link to="/presupuesto/editar" className="pill">
              Editar
            </Link>
          )
        }
      />

      <SegmentedControl
        label="Vista"
        options={VIEWS}
        value={view}
        onChange={(v) => setParams(v === 'graficas' ? { vista: v } : {}, { replace: true })}
      />

      {view === 'graficas' ? <BudgetCharts /> : <BudgetSummary today={today} />}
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
  const [fullYear, setFullYear] = useState(false)
  const pastRows = overview.rows.filter((row) => row.month <= month)
  const hiddenMonths = overview.rows.length - pastRows.length
  const yearRows = fullYear || pastRows.length === 0 ? overview.rows : pastRows
  const limits = config.limits.filter((l) => !fixedIds.includes(l.categoryId))
  const name = (id: string) => categoriesById.get(id)?.name ?? 'Categoría'
  const hero = budgetHero(ticket)
  const savedVsGoal = ticket.savedCents - ticket.savingsGoalCents
  const committed = ticket.costCents + ticket.fixed.pendingCents

  return (
    <div className="stack reveal">
        <div className="budget-hero">
          <p className="hero-label">{hero.label}</p>
          <p className={`hero-number${hero.over ? ' danger' : ''}`}>{formatCents(hero.amountCents)}</p>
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
                ? { label: 'Te pasaste por', cents: ticket.overCents, op: '=', tone: 'danger' }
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
                    <p className={`limit-row__warning${spent > limit.limitCents ? ' danger' : ''}`}>
                      {warning}
                    </p>
                  )}
                </li>
              )
            })}
          </GroupedSection>
        )}

        <GroupedSection
          title={`Ahorro en ${year}`}
          footer="El total solo suma los meses con presupuesto."
          action={
            !fullYear && hiddenMonths > 0 && pastRows.length > 0
              ? { label: 'Ver año completo', onClick: () => setFullYear(true) }
              : undefined
          }
        >
          {yearRows.map((row) => {
            const reached = row.goalCents !== null && !row.inProgress && row.savingsCents >= row.goalCents
            return (
              <ListRow
                key={row.month}
                title={monthAbbr(row.month)}
                subtitle={row.inProgress ? 'En curso' : undefined}
                value={formatCents(row.savingsCents)}
                valueClassName={reached ? 'amount--income' : undefined}
                valueSub={row.goalCents === null ? 'Sin meta' : `Meta ${formatCents(row.goalCents)}`}
              />
            )
          })}
          <ListRow
            className="row--result"
            title="Total"
            value={formatCents(overview.totalSavingsCents)}
            valueClassName={
              overview.totalSavingsCents >= overview.totalGoalCents ? 'amount--income' : undefined
            }
            valueSub={`Meta ${formatCents(overview.totalGoalCents)}`}
          />
        </GroupedSection>
    </div>
  )
}

/** A small-caps header over content that draws its own card. */
