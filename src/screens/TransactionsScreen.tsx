import { useSearchParams } from 'react-router'
import { ChipGroup } from '../components/ChipGroup'
import { GroupedSection } from '../components/GroupedSection'
import { LargeTitle } from '../components/LargeTitle'
import { MonthPill, PillSelect } from '../components/PillSelect'
import { QueryState } from '../components/QueryState'
import { useLookups } from '../data/lookups'
import { useTransactions, type TransactionKind } from '../data/transactions'
import { TransactionRow } from '../features/transactions/TransactionRow'
import { groupByDay } from '../features/transactions/groupByDay'
import { useTransactionSheet } from '../features/transactions/sheetContext'
import { currentMonth, formatDayHeading, todayLocal } from '../lib/dates'

// URL value ("tipo") → filter; "" is every kind.
const KIND_OPTIONS = [
  { value: '', label: 'Todos' },
  { value: 'gastos', label: 'Gastos' },
  { value: 'ingresos', label: 'Ingresos' },
  { value: 'reembolsos', label: 'Reembolsos' },
  { value: 'transferencias', label: 'Transferencias' },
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
  const accountName = accountId ? accountsById.get(accountId)?.name : undefined
  const categoryName = categoryId ? categoriesById.get(categoryId)?.name : undefined

  return (
    <main className="screen screen--movements">
      <LargeTitle title="Movimientos" />

      <div className="pill-row">
        <MonthPill month={month} onChange={(value) => setParam('mes', value)} />
        <PillSelect
          label="Cuenta"
          text={accountName ?? 'Todas las cuentas'}
          value={accountId ?? ''}
          onChange={(value) => setParam('cuenta', value)}
        >
          <option value="">Todas las cuentas</option>
          {(accounts.data ?? []).map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
              {a.archived ? ' (archivada)' : ''}
            </option>
          ))}
        </PillSelect>
        <PillSelect
          label="Categoría"
          text={categoryName ?? 'Categoría'}
          value={categoryId ?? ''}
          onChange={(value) => setParam('categoria', value)}
        >
          <option value="">Todas las categorías</option>
          <optgroup label="Gastos">
            {expenseCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Ingresos">
            {incomeCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </optgroup>
        </PillSelect>
      </div>

      <ChipGroup
        label="Tipo de movimiento"
        options={KIND_OPTIONS}
        value={kindParam}
        onChange={(value) => setParam('tipo', value)}
        scroll
      />

      {transactions.isPending || transactions.error ? (
        <QueryState error={transactions.error} onRetry={() => transactions.refetch()} />
      ) : transactions.data.length === 0 ? (
        <p className="muted">No hay movimientos con estos filtros.</p>
      ) : (
        groupByDay(transactions.data).map(([day, items]) => (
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
        ))
      )}
    </main>
  )
}
