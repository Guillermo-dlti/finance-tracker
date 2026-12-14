import { useSearchParams } from 'react-router'
import { QueryState } from '../components/QueryState'
import { useLookups } from '../data/lookups'
import { useTransactions, type TransactionKind } from '../data/transactions'
import { TransactionRow } from '../features/transactions/TransactionRow'
import { useTransactionSheet } from '../features/transactions/sheetContext'
import { currentMonth, formatDayHeading, todayLocal } from '../lib/dates'
import type { Transaction } from '../lib/types'

// URL value ("tipo") → filter; "" is every kind.
const KIND_OPTIONS: [string, string][] = [
  ['', 'Todos'],
  ['gastos', 'Gastos'],
  ['ingresos', 'Ingresos'],
  ['reembolsos', 'Reembolsos'],
  ['transferencias', 'Transferencias'],
]
const KIND_BY_PARAM: Record<string, TransactionKind | undefined> = {
  gastos: 'expense',
  ingresos: 'income',
  reembolsos: 'refund',
  transferencias: 'transfer',
}

export function TransactionsScreen() {
  const [params, setParams] = useSearchParams()
  const month = params.get('mes') || currentMonth()
  const accountId = params.get('cuenta') || undefined
  const categoryId = params.get('categoria') || undefined
  const kindParam = params.get('tipo') ?? ''
  const kind = KIND_BY_PARAM[kindParam]

  const { openTransactionSheet } = useTransactionSheet()
  const { accounts, categories, accountsById, categoriesById } = useLookups()
  const refundCategoryIds = (categories.data ?? []).filter((c) => c.is_refund).map((c) => c.id)
  const transactions = useTransactions({
    month,
    accountId,
    categoryId,
    kind,
    refundCategoryIds: kind === 'income' || kind === 'refund' ? refundCategoryIds : undefined,
  })

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const expenseCategories = (categories.data ?? []).filter((c) => c.kind === 'expense')
  const incomeCategories = (categories.data ?? []).filter((c) => c.kind === 'income')
  const today = todayLocal()

  return (
    <main className="screen">
      <h1 className="screen__title">Movimientos</h1>

      <div className="filters">
        <div className="segmented segmented--scroll" role="group" aria-label="Tipo de movimiento">
          {KIND_OPTIONS.map(([param, label]) => (
            <button
              key={param}
              type="button"
              className={`segmented__item${kindParam === param ? ' segmented__item--active' : ''}`}
              aria-pressed={kindParam === param}
              onClick={() => setParam('tipo', param)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="field">
          <span className="field__label">Mes</span>
          <input
            className="field__input"
            type="month"
            value={month}
            onChange={(e) => setParam('mes', e.target.value)}
          />
        </label>
        <div className="filters__row">
          <label className="field">
            <span className="field__label">Cuenta</span>
            <select
              className="field__input"
              value={accountId ?? ''}
              onChange={(e) => setParam('cuenta', e.target.value)}
            >
              <option value="">Todas</option>
              {(accounts.data ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                  {a.archived ? ' (archivada)' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">Categoría</span>
            <select
              className="field__input"
              value={categoryId ?? ''}
              onChange={(e) => setParam('categoria', e.target.value)}
            >
              <option value="">Todas</option>
              <optgroup label="Gastos">
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Ingresos">
                {incomeCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
        </div>
      </div>

      {transactions.isPending || transactions.error ? (
        <QueryState error={transactions.error} onRetry={() => transactions.refetch()} />
      ) : transactions.data.length === 0 ? (
        <p className="muted">No hay movimientos con estos filtros.</p>
      ) : (
        groupByDay(transactions.data).map(([day, items]) => (
          <section key={day} className="day-group">
            <h2 className="day-group__title">{formatDayHeading(day, today)}</h2>
            <ul className="tx-list">
              {items.map((t) => (
                <TransactionRow
                  key={t.id}
                  transaction={t}
                  accountsById={accountsById}
                  categoriesById={categoriesById}
                  onSelect={openTransactionSheet}
                />
              ))}
            </ul>
          </section>
        ))
      )}
    </main>
  )
}

/** Groups transactions (already sorted newest first) by occurred_on. */
function groupByDay(transactions: Transaction[]): [string, Transaction[]][] {
  const groups = new Map<string, Transaction[]>()
  for (const t of transactions) {
    const list = groups.get(t.occurred_on)
    if (list) list.push(t)
    else groups.set(t.occurred_on, [t])
  }
  return [...groups.entries()]
}
