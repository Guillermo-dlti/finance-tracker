import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import { ListRow } from '../components/ListRow'
import { ProgressBar } from '../components/ProgressBar'
import { QueryState } from '../components/QueryState'
import { useAccountBalances } from '../data/accounts'
import { useBudgetMonth } from '../data/budget'
import { useLookups } from '../data/lookups'
import { useImportErrorCount, usePendingReviewCount } from '../data/review'
import { useRecentTransactions } from '../data/transactions'
import { useMonthlyTotals } from '../data/totals'
import { barLabel, fixedCategoryIds } from '../features/budget/budgetSummary'
import { accountSummary, homeHero } from '../features/home/homeText'
import { TransactionRow } from '../features/transactions/TransactionRow'
import { useTransactionSheet } from '../features/transactions/sheetContext'
import { useVisibleTransactions } from '../features/transactions/undoContext'
import { budgetTicket } from '../lib/budget'
import { monthOf, todayLocal } from '../lib/dates'
import { formatCents } from '../lib/money'
import type { Category } from '../lib/types'

export function HomeScreen() {
  const today = todayLocal()
  const month = monthOf(today)
  const { openTransactionSheet } = useTransactionSheet()
  const { accounts, accountsById, categoriesById } = useLookups()
  const balances = useAccountBalances()
  const recent = useRecentTransactions(3)
  const recentShown = useVisibleTransactions(recent.data ?? [])
  const pendingCount = usePendingReviewCount().data ?? 0
  const emailErrorCount = useImportErrorCount().data ?? 0

  const activeAccounts = (accounts.data ?? []).filter((a) => !a.archived)

  return (
    <main className="screen screen--home">
      <BudgetHero month={month} today={today} categoriesById={categoriesById} />

      {(pendingCount > 0 || emailErrorCount > 0) && (
        <Link
          to={pendingCount > 0 ? '/por-revisar' : '/mas/correos'}
          state={{ from: '/' }}
          className="notice-card"
        >
          <span className="notice-card__icon">
            <Icon name={pendingCount > 0 ? 'inbox' : 'mail'} size={18} />
          </span>
          <span className="notice-card__text">
            <span className="notice-card__title">
              {pendingCount > 0
                ? `${pendingCount} por revisar`
                : `${emailErrorCount} ${emailErrorCount === 1 ? 'correo no reconocido' : 'correos no reconocidos'}`}
            </span>
            <span className="notice-card__subtitle">
              {pendingCount > 0 ? 'Llegaron de tu correo' : 'Captúralos a mano'}
            </span>
          </span>
          <Icon name="chevronRight" size={16} strokeWidth={2} className="row__chevron" />
        </Link>
      )}

      <section className="section">
        <h2 className="title-2 section__heading">Cuentas</h2>
        {accounts.isPending || accounts.error ? (
          <QueryState error={accounts.error} onRetry={() => accounts.refetch()} />
        ) : activeAccounts.length === 0 ? (
          <div className="group group--padded empty">
            <p className="muted">Aún no tienes cuentas.</p>
            <Link to="/mas/cuentas/nueva" className="button button--primary">
              Agregar cuenta
            </Link>
          </div>
        ) : (
          <div className="group reveal">
            {activeAccounts.map((account) => {
              const s = accountSummary(account, balances.data?.get(account.id), today)
              return (
                <ListRow
                  key={account.id}
                  to={`/cuentas/${account.id}`}
                  chevron={false}
                  title={<span className="row__title--medium">{account.name}</span>}
                  subtitle={s.subtitle}
                  value={s.value}
                  valueSub={s.valueSub}
                  strongValue
                />
              )
            })}
          </div>
        )}
      </section>

      <section className="section">
        <div className="section__header">
          <h2 className="title-2">Recientes</h2>
          <Link to="/movimientos" className="section__action">
            Ver todos
          </Link>
        </div>
        {recent.isPending || recent.error ? (
          <QueryState error={recent.error} onRetry={() => recent.refetch()} />
        ) : recentShown.length === 0 ? (
          <p className="muted">Todavía no hay movimientos. Toca + para registrar uno.</p>
        ) : (
          <ul className="group reveal">
            {recentShown.map((t) => (
              <TransactionRow
                key={t.id}
                transaction={t}
                accountsById={accountsById}
                categoriesById={categoriesById}
                onSelect={openTransactionSheet}
              />
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}

/** "Diciembre · te quedan", the big number, per day and the progress bar. */
function BudgetHero({
  month,
  today,
  categoriesById,
}: {
  month: string
  today: string
  categoriesById: Map<string, Category>
}) {
  const config = useBudgetMonth(month)
  // Budget months and refunds netted, like the Budget screen.
  const totals = useMonthlyTotals(month, month)

  if (config.isPending || config.error || totals.isPending || totals.error) {
    return (
      <QueryState
        skeleton="hero"
        error={config.error ?? totals.error}
        onRetry={() => {
          config.refetch()
          totals.refetch()
        }}
      />
    )
  }
  if (!config.data) {
    return (
      <Link to="/presupuesto/editar" className="notice-card">
        <span className="notice-card__text">
          <span className="notice-card__title">Configura tu presupuesto</span>
          <span className="notice-card__subtitle">Para saber cuánto te queda este mes</span>
        </span>
        <Icon name="chevronRight" size={16} strokeWidth={2} className="row__chevron" />
      </Link>
    )
  }

  const ticket = budgetTicket(
    config.data,
    totals.data,
    month,
    fixedCategoryIds(categoriesById, config.data),
    today,
  )
  const hero = homeHero(ticket, month)

  return (
    <div className="home-hero reveal">
      <p className="hero-label">{hero.label}</p>
      <p className={`hero-number${hero.over ? ' danger' : ''}`}>{formatCents(hero.amountCents)}</p>
      {hero.detail && <p className="hero-sub">{hero.detail}</p>}
      <div className="home-hero__bar">
        <ProgressBar
          value={ticket.costCents}
          max={ticket.budgetCents}
          level={hero.over ? 'over' : 'ok'}
          label="Presupuesto del mes"
          valueText={barLabel(ticket)}
        />
      </div>
      <div className="home-hero__legend">
        <span>Te costó {formatCents(ticket.costCents)}</span>
        <span>de {formatCents(ticket.budgetCents)}</span>
      </div>
    </div>
  )
}
