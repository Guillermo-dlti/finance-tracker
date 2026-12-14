import { Link } from 'react-router'
import { QueryState } from '../components/QueryState'
import { useAccountBalances } from '../data/accounts'
import { useBudgetMonth } from '../data/budget'
import { useLookups } from '../data/lookups'
import { usePendingCount } from '../data/review'
import { useAccountTransactionsSince, useRecentTransactions } from '../data/transactions'
import { useMonthlyTotals } from '../data/totals'
import { BudgetResult } from '../features/budget/BudgetResult'
import { StackedBudgetBar } from '../features/budget/StackedBudgetBar'
import { barLabel, fixedCategoryIds } from '../features/budget/budgetSummary'
import { TransactionRow } from '../features/transactions/TransactionRow'
import { useTransactionSheet } from '../features/transactions/sheetContext'
import { creditPeriodCharges } from '../lib/balances'
import {
  budgetTicket,
  categoryCosts,
  monthSums,
  stackedBar,
  type BudgetTicket,
  type CategoryCosts,
} from '../lib/budget'
import {
  creditPeriod,
  formatMonth,
  formatShortDate,
  monthOf,
  previousCreditPeriod,
  todayLocal,
  type Period,
} from '../lib/dates'
import { formatCents } from '../lib/money'
import { ACCOUNT_TYPE_LABELS, type Account, type Category } from '../lib/types'

export function HomeScreen() {
  const today = todayLocal()
  const month = monthOf(today)
  const { openTransactionSheet } = useTransactionSheet()
  const { accounts, accountsById, categoriesById } = useLookups()
  const balances = useAccountBalances()
  // Budget months and refunds netted, like the Budget screen.
  const monthTotals = useMonthlyTotals(month, month)
  const recent = useRecentTransactions(5)
  const pendingCount = usePendingCount().data ?? 0

  const activeAccounts = (accounts.data ?? []).filter((a) => !a.archived)
  const creditAccounts = activeAccounts.filter(
    (a) => a.type === 'credit' && a.statement_day !== null,
  )
  const periods = new Map<string, { previous: Period; current: Period }>(
    creditAccounts.map((a) => [
      a.id,
      {
        previous: previousCreditPeriod(today, a.statement_day!),
        current: creditPeriod(today, a.statement_day!),
      },
    ]),
  )
  const earliest = [...periods.values()].map((p) => p.previous.start).sort()[0] ?? today
  const creditTx = useAccountTransactionsSince(
    creditAccounts.map((a) => a.id),
    earliest,
  )

  const summary = monthSums(monthTotals.data ?? [], month)

  return (
    <main className="screen">
      <header className="home-header">
        <h1 className="screen__title">Inicio</h1>
        <Link to="/ajustes" className="icon-button" aria-label="Ajustes">
          <svg
            viewBox="0 0 24 24"
            width="24"
            height="24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
          </svg>
        </Link>
      </header>

      {pendingCount > 0 && (
        <Link to="/por-revisar" className="review-banner">
          <span>
            {pendingCount === 1
              ? '1 movimiento por revisar'
              : `${pendingCount} movimientos por revisar`}
          </span>
          <span aria-hidden="true">›</span>
        </Link>
      )}

      <section className="card" aria-labelledby="month-title">
        <h2 id="month-title" className="card__title">
          {formatMonth(month)}
        </h2>
        {monthTotals.isPending || monthTotals.error ? (
          <QueryState error={monthTotals.error} onRetry={() => monthTotals.refetch()} />
        ) : (
          <dl className="summary">
            <div>
              <dt>Ingresos</dt>
              <dd className="amount--income">{formatCents(summary.incomeCents)}</dd>
            </div>
            <div>
              <dt>Te costó</dt>
              <dd className="amount--expense">{formatCents(summary.costCents)}</dd>
            </div>
            <div>
              <dt>Balance</dt>
              <dd>{formatCents(summary.incomeCents - summary.costCents)}</dd>
            </div>
          </dl>
        )}
      </section>

      <BudgetSummaryCard month={month} today={today} categoriesById={categoriesById} />

      <section className="card" aria-labelledby="accounts-title">
        <h2 id="accounts-title" className="card__title">
          Cuentas
        </h2>
        {accounts.isPending || accounts.error ? (
          <QueryState error={accounts.error} onRetry={() => accounts.refetch()} />
        ) : activeAccounts.length === 0 ? (
          <div className="empty">
            <p className="muted">Aún no tienes cuentas.</p>
            <Link to="/ajustes/cuentas/nueva" className="button button--primary">
              Agregar cuenta
            </Link>
          </div>
        ) : (
          <ul className="account-list">
            {activeAccounts.map((account) => (
              <AccountBalanceRow
                key={account.id}
                account={account}
                balance={balances.data?.get(account.id)}
                periods={periods.get(account.id)}
                creditTx={creditTx.data}
              />
            ))}
          </ul>
        )}
      </section>

      <section className="card" aria-labelledby="recent-title">
        <div className="card__header">
          <h2 id="recent-title" className="card__title">
            Últimos movimientos
          </h2>
          <Link to="/movimientos" className="link">
            Ver todos
          </Link>
        </div>
        {recent.isPending || recent.error ? (
          <QueryState error={recent.error} onRetry={() => recent.refetch()} />
        ) : recent.data.length === 0 ? (
          <p className="muted">Todavía no hay movimientos. Toca + para registrar uno.</p>
        ) : (
          <ul className="tx-list">
            {recent.data.map((t) => (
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

function BudgetSummaryCard({
  month,
  today,
  categoriesById,
}: {
  month: string
  today: string
  categoriesById: Map<string, Category>
}) {
  const config = useBudgetMonth(month)
  const totals = useMonthlyTotals(month, month)

  return (
    <section className="card" aria-labelledby="budget-title">
      <div className="card__header">
        <h2 id="budget-title" className="card__title">
          Presupuesto
        </h2>
        <Link to="/presupuesto" className="link">
          Ver detalle
        </Link>
      </div>
      {config.isPending || config.error || totals.isPending || totals.error ? (
        <QueryState
          error={config.error ?? totals.error}
          onRetry={() => {
            config.refetch()
            totals.refetch()
          }}
        />
      ) : !config.data ? (
        <Link to="/presupuesto/editar" className="link">
          Configura tu presupuesto
        </Link>
      ) : (
        <CompactBudget
          ticket={budgetTicket(
            config.data,
            totals.data,
            month,
            fixedCategoryIds(categoriesById, config.data),
            today,
          )}
          costs={categoryCosts(totals.data, month)}
          categoriesById={categoriesById}
        />
      )}
    </section>
  )
}

function CompactBudget({
  ticket,
  costs,
  categoriesById,
}: {
  ticket: BudgetTicket
  costs: CategoryCosts
  categoriesById: Map<string, Category>
}) {
  const bar = stackedBar(costs, ticket.budgetCents, ticket.fixed.pendingCents)
  return (
    <div className="budget-compact">
      <p className="budget-compact__equation">
        <span>
          <span className="muted">Gastaste</span> {formatCents(ticket.spentCents)}
        </span>{' '}
        <span>
          − <span className="muted">te reembolsaron</span> {formatCents(ticket.refundCents)}
        </span>{' '}
        <span>
          = <span className="muted">te costó</span> <strong>{formatCents(ticket.costCents)}</strong>
        </span>{' '}
        <span className="muted">de {formatCents(ticket.budgetCents)}</span>
      </p>
      <StackedBudgetBar
        bar={bar}
        categoriesById={categoriesById}
        compact
        label={barLabel(ticket)}
      />
      <BudgetResult ticket={ticket} />
    </div>
  )
}

function AccountBalanceRow({
  account,
  balance,
  periods,
  creditTx,
}: {
  account: Account
  balance: number | undefined
  periods?: { previous: Period; current: Period }
  creditTx?: Parameters<typeof creditPeriodCharges>[0]
}) {
  const isCredit = account.type === 'credit'
  const range = (p: Period) => `${formatShortDate(p.start)}–${formatShortDate(p.end)}`

  let balanceText = '…'
  if (balance !== undefined) {
    if (!isCredit) balanceText = formatCents(balance)
    else if (balance >= 0) balanceText = `Debes ${formatCents(balance)}`
    else balanceText = `A favor ${formatCents(-balance)}`
  }

  return (
    <li className="account-row">
      <div className="account-row__main">
        <span className="account-row__name">{account.name}</span>
        <span className={`account-row__balance${!isCredit && (balance ?? 0) < 0 ? ' amount--expense' : ''}`}>
          {balanceText}
        </span>
      </div>
      <span className="account-row__type">{ACCOUNT_TYPE_LABELS[account.type]}</span>
      {isCredit && periods && (
        <dl className="account-row__periods">
          <div>
            <dt>Al corte ({range(periods.previous)})</dt>
            <dd>
              {creditTx
                ? formatCents(creditPeriodCharges(creditTx, account.id, periods.previous))
                : '…'}
            </dd>
          </div>
          <div>
            <dt>Periodo actual ({range(periods.current)})</dt>
            <dd>
              {creditTx
                ? formatCents(creditPeriodCharges(creditTx, account.id, periods.current))
                : '…'}
            </dd>
          </div>
        </dl>
      )}
    </li>
  )
}
