import { useState } from 'react'
import { Link } from 'react-router'
import { ProgressBar } from '../components/ProgressBar'
import { QueryState } from '../components/QueryState'
import { useBudgetMonth, useBudgetYear } from '../data/budget'
import { useLookups } from '../data/lookups'
import { useMonthlyTotals } from '../data/totals'
import { BudgetResult } from '../features/budget/BudgetResult'
import { SegmentDetail } from '../features/budget/SegmentDetail'
import { StackedBudgetBar } from '../features/budget/StackedBudgetBar'
import { TicketLines } from '../features/budget/TicketLines'
import { barLabel, fixedCategoryIds } from '../features/budget/budgetSummary'
import { budgetWarning } from '../features/budget/budgetText'
import {
  budgetLevel,
  budgetTicket,
  categoryCosts,
  costMap,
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

export function BudgetScreen() {
  const today = todayLocal()
  const month = monthOf(today)
  const year = Number(month.slice(0, 4))
  const config = useBudgetMonth(month)
  const yearConfigs = useBudgetYear(year)
  const totals = useMonthlyTotals(`${year}-01`, month)
  const { categoriesById } = useLookups()

  const queries = [config, yearConfigs, totals]
  const failed = queries.find((q) => q.error)
  const loading = queries.some((q) => q.isPending)

  return (
    <main className="screen">
      <header className="home-header">
        <div>
          <h1 className="screen__title">Presupuesto</h1>
          <p className="muted">{formatMonth(month)}</p>
        </div>
        {config.data && (
          <Link to="/presupuesto/editar" className="button button--secondary">
            Editar
          </Link>
        )}
      </header>

      {failed || loading ? (
        <QueryState
          error={failed?.error}
          onRetry={() => queries.forEach((q) => q.refetch())}
        />
      ) : !config.data ? (
        <section className="card empty">
          <p>
            Aún no tienes presupuesto. Captura tus ingresos del mes y cuánto quieres ahorrar.
          </p>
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
      )}
    </main>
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
  const [selected, setSelected] = useState<string | null>(null)
  const fixedIds = fixedCategoryIds(categoriesById, config)
  const ticket = budgetTicket(config, totals, month, fixedIds, today)
  const costs = categoryCosts(totals, month)
  const costByCategory = costMap(costs)
  const bar = stackedBar(costs, ticket.budgetCents, ticket.fixed.pendingCents)
  const overview = yearOverview(totals, yearConfigs, year, today)
  const limits = config.limits.filter((l) => !fixedIds.includes(l.categoryId))
  const name = (id: string) => {
    const c = categoriesById.get(id)
    return c ? `${c.icon} ${c.name}` : 'Categoría'
  }
  const savedVsGoal = ticket.savedCents - ticket.savingsGoalCents

  return (
    <>
      <section className="card" aria-labelledby="plan-title">
        <h2 id="plan-title" className="card__title">
          Presupuesto
        </h2>
        <TicketLines
          lines={[
            { label: 'Ingresos planeados', cents: ticket.plannedIncomeCents },
            { label: `Ahorro (${ticket.savingsPct} %)`, cents: ticket.savingsGoalCents, op: '−' },
            { label: 'Puedes gastar', cents: ticket.budgetCents, op: '=', strong: true },
          ]}
        />
      </section>

      {fixedIds.length > 0 && (
        <section className="card" aria-labelledby="fixed-title">
          <h2 id="fixed-title" className="card__title">
            Gastos fijos
          </h2>
          <ul className="fixed-list">
            {ticket.fixed.items.map((item) => (
              <li key={item.categoryId} className="fixed-row">
                <span>{name(item.categoryId)}</span>
                <span className="fixed-row__amounts">
                  {item.plannedCents > 0 ? (
                    <>
                      {formatCents(item.plannedCents)} planeado ·{' '}
                      {item.pendingCents === 0 ? (
                        <span className="amount--income">pagado ✓</span>
                      ) : (
                        <span className="muted">{formatCents(item.costCents)} pagado</span>
                      )}
                    </>
                  ) : (
                    <>
                      {formatCents(item.costCents)} <span className="muted">· sin monto planeado</span>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
          <TicketLines
            lines={[
              { label: 'Puedes gastar', cents: ticket.budgetCents },
              { label: 'Fijos', cents: ticket.fixed.totalCents, op: '−' },
              { label: 'Libre para lo demás', cents: ticket.freeCents, op: '=', strong: true },
            ]}
          />
        </section>
      )}

      <section className="card" aria-labelledby="spent-title">
        <h2 id="spent-title" className="card__title">
          Lo que llevas
        </h2>
        <TicketLines
          lines={[
            { label: 'Gastaste', cents: ticket.spentCents },
            { label: 'Te reembolsaron', cents: ticket.refundCents, op: '−' },
            { label: 'Te costó', cents: ticket.costCents, op: '=', strong: true },
          ]}
        />
        <TicketLines
          lines={[
            { label: 'Puedes gastar', cents: ticket.budgetCents },
            { label: 'Te costó', cents: ticket.costCents, op: '−' },
            ...(ticket.fixed.pendingCents > 0
              ? [{ label: 'Fijos por pagar', cents: ticket.fixed.pendingCents, op: '−' as const }]
              : []),
          ]}
        />
        <BudgetResult ticket={ticket} />
        <StackedBudgetBar
          bar={bar}
          categoriesById={categoriesById}
          selected={selected}
          onSelect={setSelected}
          label={barLabel(ticket)}
        />
        {selected && (
          <SegmentDetail
            selected={selected}
            segments={bar.segments}
            costs={costs.categories}
            unassignedRefundCents={costs.unassignedRefundCents}
            fixed={ticket.fixed}
            budgetCents={ticket.budgetCents}
            leftCents={ticket.leftCents}
            month={month}
            categoriesById={categoriesById}
          />
        )}
      </section>

      <section className="card" aria-labelledby="savings-title">
        <h2 id="savings-title" className="card__title">
          Ahorro del mes
        </h2>
        <TicketLines
          lines={[
            { label: 'Ingresos reales', cents: ticket.incomeCents, tone: 'income' },
            { label: 'Te costó', cents: ticket.costCents, op: '−' },
            {
              label: 'Ahorraste',
              cents: ticket.savedCents,
              op: '=',
              strong: true,
              tone: ticket.savedCents < 0 ? 'expense' : undefined,
            },
          ]}
        />
        <p>
          <span className="muted">
            Meta {formatCents(ticket.savingsGoalCents)} ({ticket.savingsPct} %) ·{' '}
          </span>
          {savedVsGoal >= 0 ? (
            <span className="amount--income">✓ vas {formatCents(savedVsGoal)} arriba</span>
          ) : (
            <span className="amount--expense">te faltan {formatCents(-savedVsGoal)}</span>
          )}
        </p>
        <p className="muted">
          Ingresos recibidos: {formatCents(ticket.incomeCents)} de{' '}
          {formatCents(ticket.plannedIncomeCents)} planeados.
        </p>
      </section>

      {limits.length > 0 && (
        <section className="card" aria-labelledby="limits-title">
          <h2 id="limits-title" className="card__title">
            Límites por categoría
          </h2>
          <ul className="limit-list">
            {limits.map((limit) => {
              const spent = costByCategory.get(limit.categoryId) ?? 0
              const warning = budgetWarning(spent, limit.limitCents)
              const level = budgetLevel(spent, limit.limitCents)
              const categoryName = categoriesById.get(limit.categoryId)?.name ?? 'la categoría'
              return (
                <li key={limit.categoryId} className="limit-row">
                  <div className="limit-row__header">
                    <span>{name(limit.categoryId)}</span>
                    <span className="limit-row__amounts">
                      {formatCents(spent)}
                      <span className="muted"> / {formatCents(limit.limitCents)}</span>
                    </span>
                  </div>
                  <ProgressBar
                    value={spent}
                    max={limit.limitCents}
                    level={level}
                    label={`Te costó ${categoryName}`}
                    valueText={`${formatCents(spent)} de ${formatCents(limit.limitCents)}`}
                  />
                  {warning && (
                    <p className={`budget-warning budget-warning--${level}`}>{warning}</p>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section className="card" aria-labelledby="year-title">
        <h2 id="year-title" className="card__title">
          Ahorro en {year}
        </h2>
        <table className="year-table">
          <thead>
            <tr>
              <th scope="col">Mes</th>
              <th scope="col">Ahorraste</th>
              <th scope="col">Meta</th>
            </tr>
          </thead>
          <tbody>
            {overview.rows.map((row) => (
              <tr key={row.month}>
                <th scope="row">
                  {monthAbbr(row.month)}
                  {row.inProgress && <span className="muted"> (en curso)</span>}
                </th>
                <td
                  className={
                    row.goalCents === null || row.inProgress
                      ? undefined
                      : row.savingsCents >= row.goalCents
                        ? 'amount--income'
                        : 'amount--expense'
                  }
                >
                  {formatCents(row.savingsCents)}
                </td>
                <td>{row.goalCents === null ? '—' : formatCents(row.goalCents)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              <td
                className={
                  overview.totalSavingsCents >= overview.totalGoalCents
                    ? 'amount--income'
                    : 'amount--expense'
                }
              >
                {formatCents(overview.totalSavingsCents)}
              </td>
              <td>{formatCents(overview.totalGoalCents)}</td>
            </tr>
          </tfoot>
        </table>
        <p className="muted">El total solo suma los meses con presupuesto.</p>
      </section>
    </>
  )
}
