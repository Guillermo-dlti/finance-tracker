import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { SegmentedControl } from '../components/SegmentedControl'
import { GroupedSection } from '../components/GroupedSection'
import { LargeTitle } from '../components/LargeTitle'
import { MonthStepper } from '../components/MonthStepper'
import { QueryState } from '../components/QueryState'
import { useLookups } from '../data/lookups'
import { useMonthRange } from '../data/totals'
import {
  useRecentCategoryIds,
  useTransactions,
  type TransactionKind,
} from '../data/transactions'
import {
  activeCount,
  filterChips,
  filtersFromParams,
  KIND_OPTIONS,
  NO_FILTERS,
  paramsWithFilters,
  removeChip,
  toggleId,
  type Filters,
} from '../features/filters/filters'
import {
  AccountChoices,
  CategoryChecklist,
  FilterButton,
  FilterChips,
  FilterSection,
  FilterSheet,
} from '../features/filters/FilterSheet'
import { SelectionBar } from '../features/transactions/SelectionBar'
import { TransactionRow } from '../features/transactions/TransactionRow'
import { groupByDay } from '../features/transactions/groupByDay'
import { useTransactionSheet } from '../features/transactions/sheetContext'
import { useUndoDelete, useVisibleTransactions } from '../features/transactions/undoContext'
import { currentMonth, formatDayHeading, todayLocal } from '../lib/dates'
import type { Transaction } from '../lib/types'

// URL value ("tipo") → filter; "" is every kind.
const KIND_BY_PARAM: Record<string, TransactionKind | undefined> = {
  gastos: 'expense',
  ingresos: 'income',
  reembolsos: 'refund',
  transferencias: 'transfer',
}

export function TransactionsScreen() {
  const [params, setParams] = useSearchParams()
  const month = params.get('mes') || currentMonth()
  const range = useMonthRange()
  const filters = filtersFromParams(params)
  const kind = KIND_BY_PARAM[filters.kind]

  const { openTransactionSheet } = useTransactionSheet()
  const [filtering, setFiltering] = useState(false)
  const recentCategoryIds = useRecentCategoryIds().data ?? []
  const { accounts, categories, accountsById, categoriesById } = useLookups()
  const refundCategoryIds = (categories.data ?? []).filter((c) => c.is_refund).map((c) => c.id)
  const transactions = useTransactions({
    month,
    accountIds: filters.accountIds,
    categoryIds: filters.categoryIds,
    kind,
    refundCategoryIds: kind === 'income' || kind === 'refund' ? refundCategoryIds : undefined,
  })
  const shownTransactions = useVisibleTransactions(transactions.data ?? [])
  const { deleteWithUndo } = useUndoDelete()

  // Selection mode: rows toggle instead of opening, and the selection bar
  // replaces the tab bar. Only rows still on screen count as selected.
  const [selecting, setSelecting] = useState(false)
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set())
  const selected = shownTransactions.filter((t) => selectedIds.has(t.id))

  function toggleSelecting() {
    setSelecting((on) => !on)
    setSelectedIds(new Set())
  }

  function toggle(transaction: Transaction) {
    setSelectedIds((ids) => {
      const next = new Set(ids)
      if (!next.delete(transaction.id)) next.add(transaction.id)
      return next
    })
  }

  function afterBulk(failedIds: string[]) {
    setSelectedIds(new Set(failedIds))
    if (failedIds.length === 0) setSelecting(false)
  }

  function setMonth(value: string) {
    const next = new URLSearchParams(params)
    next.set('mes', value)
    setParams(next, { replace: true })
  }

  function setFilters(next: Filters) {
    setParams(paramsWithFilters(params, next), { replace: true })
  }

  const expenseCategories = (categories.data ?? []).filter((c) => c.kind === 'expense')
  const incomeCategories = (categories.data ?? []).filter((c) => c.kind === 'income')
  const today = todayLocal()
  // Archived accounts still have history: they go last.
  const allAccounts = accounts.data ?? []
  const accountChoices = [
    ...allAccounts.filter((a) => !a.archived),
    ...allAccounts.filter((a) => a.archived),
  ]
  const filterCount = activeCount(filters)
  const chips = filterChips(filters, allAccounts, (id) => categoriesById.get(id)?.name)

  return (
    <main className="screen screen--movements">
      <LargeTitle
        title={
          !selecting
            ? 'Movimientos'
            : selected.length === 0
              ? 'Seleccionar'
              : selected.length === 1
                ? '1 seleccionado'
                : `${selected.length} seleccionados`
        }
        action={
          <span className="title-actions">
            {!selecting && <FilterButton count={filterCount} onClick={() => setFiltering(true)} />}
            {(selecting || shownTransactions.length > 0) && (
              <button type="button" className="pill" onClick={toggleSelecting}>
                {selecting ? 'Listo' : 'Seleccionar'}
              </button>
            )}
          </span>
        }
      />

      <MonthStepper month={month} onChange={setMonth} min={range.min} max={range.max} />

      <FilterChips chips={chips} onRemove={(chip) => setFilters(removeChip(filters, chip))} />

      <FilterSheet
        open={filtering}
        onClose={() => setFiltering(false)}
        onClear={() => setFilters(NO_FILTERS)}
        canClear={filterCount > 0}
      >
        {accountChoices.length > 0 && (
          <FilterSection title="Cuentas">
            <AccountChoices
              accounts={accountChoices}
              selected={filters.accountIds}
              onToggle={(id) =>
                setFilters({ ...filters, accountIds: toggleId(filters.accountIds, id) })
              }
            />
          </FilterSection>
        )}
        <FilterSection title="Tipo">
          <SegmentedControl
            label="Tipo de movimiento"
            options={KIND_OPTIONS}
            value={filters.kind}
            onChange={(value) => setFilters({ ...filters, kind: value })}
            fit
          />
        </FilterSection>
        <CategoryChecklist
          groups={[
            { title: 'Categorías de gasto', options: expenseCategories },
            { title: 'Categorías de ingreso', options: incomeCategories },
          ]}
          selected={filters.categoryIds}
          onToggle={(id) =>
            setFilters({ ...filters, categoryIds: toggleId(filters.categoryIds, id) })
          }
        />
      </FilterSheet>

      {transactions.isPending || transactions.error ? (
        <QueryState
          skeleton="days"
          error={transactions.error}
          onRetry={() => transactions.refetch()}
        />
      ) : shownTransactions.length === 0 ? (
        filterCount > 0 ? (
          <div className="filter-empty">
            <p>Ningún movimiento con estos filtros</p>
            <button type="button" className="pill" onClick={() => setFilters(NO_FILTERS)}>
              Limpiar filtros
            </button>
          </div>
        ) : (
          <p className="muted">No hay movimientos en este mes.</p>
        )
      ) : (
        <div className="stack reveal">
          {groupByDay(shownTransactions).map(([day, items]) => (
            <GroupedSection key={day} title={formatDayHeading(day, today)} as="ul">
              {items.map((t) => (
                <TransactionRow
                  key={t.id}
                  transaction={t}
                  accountsById={accountsById}
                  categoriesById={categoriesById}
                  onSelect={selecting ? toggle : openTransactionSheet}
                  onDelete={deleteWithUndo}
                  selected={selecting ? selectedIds.has(t.id) : undefined}
                />
              ))}
            </GroupedSection>
          ))}
        </div>
      )}

      {selecting && (
        <SelectionBar
          selected={selected}
          categories={categories.data ?? []}
          categoriesById={categoriesById}
          recentCategoryIds={recentCategoryIds}
          onSettled={afterBulk}
        />
      )}
    </main>
  )
}
