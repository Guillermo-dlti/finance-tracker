import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo } from 'react'
import { Link, useNavigate } from 'react-router'
import { Icon } from '../components/Icon'
import { ProgressBar } from '../components/ProgressBar'
import { QueryState } from '../components/QueryState'
import { useAccountBalances } from '../data/accounts'
import { useBudgetMonth } from '../data/budget'
import { useLookups } from '../data/lookups'
import { useImportErrorCount, usePendingReviewCount } from '../data/review'
import { recentTransactionsQuery, useRecentTransactions } from '../data/transactions'
import { useMonthlyTotals } from '../data/totals'
import { barLabel, fixedCategoryIds } from '../features/budget/budgetSummary'
import { AccountCard, AddAccountCard } from '../features/home/AccountCard'
import { CardCarousel, type CarouselCard } from '../features/home/CardCarousel'
import { cardText, homeHero, recentLabel } from '../features/home/homeText'
import { useActiveCard } from '../features/home/useActiveCard'
import { TransactionRow } from '../features/transactions/TransactionRow'
import { useTransactionSheet } from '../features/transactions/sheetContext'
import { useVisibleTransactions } from '../features/transactions/undoContext'
import { budgetTicket } from '../lib/budget'
import { navigateWithTransition } from '../lib/viewTransition'
import { monthOf, todayLocal } from '../lib/dates'
import { formatCents } from '../lib/money'
import type { Account, Category } from '../lib/types'

/** Key of the dashed "Agregar cuenta" card, last in the carousel. */
const ADD_CARD = 'add'

export function HomeScreen() {
  const today = todayLocal()
  const month = monthOf(today)
  const { openTransactionSheet } = useTransactionSheet()
  const { accounts, accountsById, categoriesById } = useLookups()
  const balances = useAccountBalances()
  const pendingCount = usePendingReviewCount().data ?? 0
  const emailErrorCount = useImportErrorCount().data ?? 0

  const activeAccounts = useMemo(
    () => (accounts.data ?? []).filter((a) => !a.archived),
    [accounts.data],
  )
  const cardKeys = useMemo(
    () => [...activeAccounts.map((a) => a.id), ADD_CARD],
    [activeAccounts],
  )
  const [activeIndex, setActiveIndex] = useActiveCard(cardKeys)

  // Recientes follows the card in front ("Agregar cuenta" shows them all).
  const activeAccount = activeAccounts[activeIndex] as Account | undefined
  const recent = useRecentTransactions(3, activeAccount?.id ?? null, !accounts.isPending)
  const recentShown = useVisibleTransactions(recent.data ?? [])

  // The neighbors' lists load ahead, so a swipe rarely waits.
  const queryClient = useQueryClient()
  useEffect(() => {
    for (const neighbor of [activeAccounts[activeIndex - 1], activeAccounts[activeIndex + 1]]) {
      if (neighbor) queryClient.prefetchQuery(recentTransactionsQuery(3, neighbor.id))
    }
  }, [activeAccounts, activeIndex, queryClient])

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

      <AccountCards
        accounts={accounts}
        activeAccounts={activeAccounts}
        balances={balances.data}
        activeIndex={activeIndex}
        onActiveChange={setActiveIndex}
      />

      <section className="section">
        <div className="section__header">
          <h2 className="title-2 recent-heading">
            Recientes
            {activeAccount && (
              <span className="recent-heading__account">
                {' · '}
                {recentLabel(activeAccount, activeAccounts)}
              </span>
            )}
          </h2>
          <Link
            to={activeAccount ? `/movimientos?cuenta=${activeAccount.id}` : '/movimientos'}
            className="section__action"
          >
            Ver todos
          </Link>
        </div>
        {recent.isPending || recent.error ? (
          <QueryState error={recent.error} onRetry={() => recent.refetch()} />
        ) : recentShown.length === 0 ? (
          <p className="muted reveal" key={activeAccount?.id ?? 'all'}>
            {activeAccount
              ? 'Esta cuenta no tiene movimientos todavía.'
              : 'Todavía no hay movimientos. Toca + para registrar uno.'}
          </p>
        ) : (
          <ul
            // A new key fades the new account's list in; the old one dims while it loads.
            key={recent.isPlaceholderData ? 'loading' : (activeAccount?.id ?? 'all')}
            className="group reveal recent-list"
            data-stale={recent.isPlaceholderData || undefined}
          >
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

/** The accounts as a carousel of cards, then "Agregar cuenta". */
function AccountCards({
  accounts,
  activeAccounts,
  balances,
  activeIndex,
  onActiveChange,
}: {
  accounts: ReturnType<typeof useLookups>['accounts']
  activeAccounts: Account[]
  balances: Map<string, number> | undefined
  activeIndex: number
  onActiveChange: (index: number) => void
}) {
  const navigate = useNavigate()

  const cards = useMemo<CarouselCard[]>(
    () => [
      ...activeAccounts.map((account) => {
        const balance = balances?.get(account.id)
        return {
          key: account.id,
          name: account.name,
          ariaLabel: `${cardText(account, balance).ariaLabel}. Ver detalle`,
          face: <AccountCard account={account} balance={balance} />,
        }
      }),
      {
        key: ADD_CARD,
        name: 'Agregar cuenta',
        ariaLabel: 'Agregar cuenta',
        face: <AddAccountCard />,
      },
    ],
    [activeAccounts, balances],
  )

  if (accounts.isPending || accounts.error) {
    return (
      <section className="section">
        <QueryState skeleton="card" error={accounts.error} onRetry={() => accounts.refetch()} />
      </section>
    )
  }

  return (
    <section className="section reveal" aria-label="Cuentas">
      <CardCarousel
        cards={cards}
        activeIndex={activeIndex}
        onActiveChange={onActiveChange}
        onOpen={(index) => {
          const card = cards[index]
          if (card.key === ADD_CARD) return navigate('/mas/cuentas/nueva')
          navigateWithTransition(
            () => navigate(`/cuentas/${card.key}`, { state: { from: '/' } }),
            'open',
          )
        }}
      />
    </section>
  )
}
