import { Link } from 'react-router'
import { ProgressBar } from '../components/ProgressBar'
import { QueryState } from '../components/QueryState'
import { useBudgetMonth, useBudgetYear } from '../data/budget'
import { useLookups } from '../data/lookups'
import { useMonthlyTotals } from '../data/totals'
import { BudgetProgress } from '../features/budget/BudgetProgress'
import { budgetWarning } from '../features/budget/budgetText'
import {
  budgetLevel,
  budgetPlan,
  monthSums,
  spentByCategory,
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
  const plan = budgetPlan(config.sources, config.savingsPct)
  const sums = monthSums(totals, month)
  const savingsCents = sums.incomeCents - sums.expenseCents
  const byCategory = spentByCategory(totals, month)
  const overview = yearOverview(totals, yearConfigs, year, today)

  return (
    <>
      <section className="card" aria-labelledby="spent-title">
        <h2 id="spent-title" className="card__title">
          Gastado
        </h2>
        <BudgetProgress
          budgetCents={plan.budgetCents}
          spentCents={sums.expenseCents}
          refundCents={sums.refundCents}
          today={today}
        />
      </section>

      <section className="card" aria-labelledby="income-title">
        <h2 id="income-title" className="card__title">
          Ingresos
        </h2>
        <p className="budget-progress__amounts">
          <strong className="amount--income">{formatCents(sums.incomeCents)}</strong>
          <span className="muted"> de {formatCents(plan.plannedIncomeCents)} planeados</span>
        </p>
        <ProgressBar
          value={sums.incomeCents}
          max={plan.plannedIncomeCents}
          level="neutral"
          label="Ingresos recibidos"
          valueText={`${formatCents(sums.incomeCents)} de ${formatCents(plan.plannedIncomeCents)}`}
        />
      </section>

      <section className="card" aria-labelledby="savings-title">
        <h2 id="savings-title" className="card__title">
          Ahorro
        </h2>
        <p className="budget-progress__amounts">
          <strong className={savingsCents < 0 ? 'amount--expense' : undefined}>
            {formatCents(savingsCents)}
          </strong>
          <span className="muted">
            {' '}
            de {formatCents(plan.savingsGoalCents)} ({config.savingsPct} %)
          </span>
        </p>
        <p className="muted">Ingresos reales − gastos del mes (sin contar reembolsos).</p>
      </section>

      {config.limits.length > 0 && (
        <section className="card" aria-labelledby="limits-title">
          <h2 id="limits-title" className="card__title">
            Límites por categoría
          </h2>
          <ul className="limit-list">
            {config.limits.map((limit) => {
              const category = categoriesById.get(limit.categoryId)
              const spent = byCategory.get(limit.categoryId) ?? 0
              const warning = budgetWarning(spent, limit.limitCents)
              const level = budgetLevel(spent, limit.limitCents)
              const name = category ? `${category.icon} ${category.name}` : 'Categoría'
              return (
                <li key={limit.categoryId} className="limit-row">
                  <div className="limit-row__header">
                    <span>{name}</span>
                    <span className="limit-row__amounts">
                      {formatCents(spent)}
                      <span className="muted"> / {formatCents(limit.limitCents)}</span>
                    </span>
                  </div>
                  <ProgressBar
                    value={spent}
                    max={limit.limitCents}
                    level={level}
                    label={`Gastado en ${category?.name ?? 'la categoría'}`}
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
              <th scope="col">Real</th>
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
