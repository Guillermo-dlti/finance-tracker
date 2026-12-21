import { useState, type MouseEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { BackHeader } from '../components/BackHeader'
import { GroupedSection } from '../components/GroupedSection'
import { ListRow } from '../components/ListRow'
import { QueryState } from '../components/QueryState'
import { SegmentedControl } from '../components/SegmentedControl'
import { useAccountBalances } from '../data/accounts'
import { useLookups } from '../data/lookups'
import { useAccountTransactionsSince, useTransactions } from '../data/transactions'
import { AccountCard } from '../features/home/AccountCard'
import { paymentDate } from '../features/home/homeText'
import { PrivateAmount } from '../features/privacy/PrivateAmount'
import { rememberActiveCard } from '../features/home/useActiveCard'
import { TransactionRow } from '../features/transactions/TransactionRow'
import {
  accountKindEmpty,
  accountKindHeading,
  accountKindOptions,
  accountKindTotal,
  filterByAccountKind,
  movementsKindParam,
  type AccountKind,
} from '../features/transactions/accountKind'
import { monthLabel } from '../features/transactions/budgetMonth'
import { groupByDay } from '../features/transactions/groupByDay'
import { useTransactionSheet } from '../features/transactions/sheetContext'
import { useVisibleTransactions } from '../features/transactions/undoContext'
import { creditPeriodCharges } from '../lib/balances'
import {
  creditPeriod,
  formatDayHeading,
  formatShortDate,
  monthOf,
  previousCreditPeriod,
  todayLocal,
  type Period,
} from '../lib/dates'
import { formatCents } from '../lib/money'
import { navigateWithTransition } from '../lib/viewTransition'
import type { Account } from '../lib/types'

const range = (p: Period) => `${formatShortDate(p.start)} – ${formatShortDate(p.end)}`

/** One account: balance, credit periods and this month's transactions. */
export function AccountDetailScreen() {
  const { accountId = '' } = useParams()
  const { accounts, accountsById } = useLookups()
  const account = accountsById.get(accountId)

  if (accounts.isPending || accounts.error) {
    return (
      <main className="screen">
        <BackHeader title="Cuenta" backTo="/" backLabel="Inicio" />
        <QueryState skeleton="hero" error={accounts.error} onRetry={() => accounts.refetch()} />
      </main>
    )
  }
  if (!account) {
    return (
      <main className="screen">
        <BackHeader title="Cuenta" backTo="/" backLabel="Inicio" />
        <p className="muted">No encontramos esta cuenta.</p>
      </main>
    )
  }
  // Keyed so the type filter starts at "Todos" on every account.
  return <AccountDetail key={account.id} account={account} />
}

function AccountDetail({ account }: { account: Account }) {
  const today = todayLocal()
  const month = monthOf(today)
  const balances = useAccountBalances()
  const balance = balances.data?.get(account.id)
  const isCredit = account.type === 'credit'
  const navigate = useNavigate()
  const fromHome = (useLocation().state as { from?: string } | null)?.from === '/'

  // Opened from a Home card: back is a step back in history, so the system's
  // back and this link land on the same Home, and the card flies back to it.
  const onBack = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault()
    // Home shows this card in front, so the card flies back to itself.
    rememberActiveCard(account.id)
    navigateWithTransition(() => (fromHome ? navigate(-1) : navigate('/')), 'close')
  }

  return (
    <main className="screen">
      <BackHeader title={account.name} backTo="/" backLabel="Inicio" onBack={onBack} />

      <div className="account-detail__card">
        <AccountCard account={account} balance={balance} />
        {isCredit && account.statement_day !== null && (
          <p className="hero-sub">
            Pagas el {formatShortDate(paymentDate(today, account.statement_day))}
          </p>
        )}
      </div>

      {isCredit && account.statement_day !== null && (
        <CreditPeriods accountId={account.id} statementDay={account.statement_day} today={today} />
      )}

      <AccountTransactions account={account} month={month} today={today} />
    </main>
  )
}

function CreditPeriods({
  accountId,
  statementDay,
  today,
}: {
  accountId: string
  statementDay: number
  today: string
}) {
  const previous = previousCreditPeriod(today, statementDay)
  const current = creditPeriod(today, statementDay)
  const tx = useAccountTransactionsSince([accountId], previous.start)
  // Balances too: "Ocultar saldos" covers them with the card's.
  const charges = (p: Period) =>
    tx.data ? <PrivateAmount amount={formatCents(creditPeriodCharges(tx.data, accountId, p))} /> : '…'

  return (
    <GroupedSection title="Periodos">
      {tx.error ? (
        <QueryState error={tx.error} onRetry={() => tx.refetch()} />
      ) : (
        <>
          <ListRow title="Al corte" subtitle={range(previous)} value={charges(previous)} strongValue />
          <ListRow title="Periodo actual" subtitle={range(current)} value={charges(current)} strongValue />
        </>
      )}
    </GroupedSection>
  )
}

function AccountTransactions({
  account,
  month,
  today,
}: {
  account: Account
  month: string
  today: string
}) {
  const { openTransactionSheet } = useTransactionSheet()
  const { categories, accountsById, categoriesById } = useLookups()
  const transactions = useTransactions({ month, accountIds: [account.id] })
  const shownTransactions = useVisibleTransactions(transactions.data ?? [])
  const [kind, setKind] = useState<AccountKind>('all')
  const isCredit = account.type === 'credit'
  const monthName = monthLabel(month)

  const refundIds = new Set((categories.data ?? []).filter((c) => c.is_refund).map((c) => c.id))
  const filtered = filterByAccountKind(shownTransactions, kind, account.id, isCredit, refundIds)
  const total = accountKindTotal(filtered, kind)

  const tipo = movementsKindParam(kind, isCredit)
  const seeAll = `/movimientos?cuenta=${account.id}${tipo ? `&tipo=${tipo}` : ''}`

  return (
    <>
      <div className="section__header">
        <h2 className="title-2">Movimientos de {monthName}</h2>
        <Link to={seeAll} className="section__action">
          Ver todos
        </Link>
      </div>
      <SegmentedControl
        label="Tipo de movimiento"
        options={accountKindOptions(isCredit)}
        value={kind}
        onChange={setKind}
        fit
      />
      {kind !== 'all' && total !== null && filtered.length > 0 && (
        <p className="hero-sub account-detail__total">
          {accountKindHeading(kind, isCredit, monthName)}: {formatCents(total)}
        </p>
      )}
      {transactions.isPending || transactions.error ? (
        <QueryState
          skeleton="days"
          error={transactions.error}
          onRetry={() => transactions.refetch()}
        />
      ) : shownTransactions.length === 0 ? (
        <p className="muted">Sin movimientos este mes.</p>
      ) : filtered.length === 0 ? (
        <p className="muted">
          {kind === 'all' ? 'Sin movimientos este mes.' : accountKindEmpty(kind, isCredit, monthName)}
        </p>
      ) : (
        <div className="stack reveal">
          {groupByDay(filtered).map(([day, items]) => (
            <GroupedSection key={day} title={formatDayHeading(day, today)} as="ul">
              {items.map((t) => (
                <TransactionRow
                  key={t.id}
                  transaction={t}
                  accountsById={accountsById}
                  categoriesById={categoriesById}
                  onSelect={openTransactionSheet}
                />
              ))}
            </GroupedSection>
          ))}
        </div>
      )}
    </>
  )
}
