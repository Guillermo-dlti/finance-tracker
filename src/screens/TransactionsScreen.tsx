import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { CategorySheet } from '../components/CategoryPicker'
import { SegmentedControl } from '../components/SegmentedControl'
import { GroupedSection } from '../components/GroupedSection'
import { LargeTitle } from '../components/LargeTitle'
import { MonthStepper } from '../components/MonthStepper'
import { PillButton, PillSelect } from '../components/PillSelect'
import { QueryState } from '../components/QueryState'
import { useLookups } from '../data/lookups'
import {
  useRecentCategoryIds,
  useTransactions,
  type TransactionKind,
} from '../data/transactions'
import { SelectionBar } from '../features/transactions/SelectionBar'
import { TransactionRow } from '../features/transactions/TransactionRow'
import { groupByDay } from '../features/transactions/groupByDay'
import { useTransactionSheet } from '../features/transactions/sheetContext'
import { useUndoDelete, useVisibleTransactions } from '../features/transactions/undoContext'
import { currentMonth, formatDayHeading, todayLocal } from '../lib/dates'
import type { Transaction } from '../lib/types'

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
  const [pickingCategory, setPickingCategory] = useState(false)
  const recentCategoryIds = useRecentCategoryIds().data ?? []
  const { accounts, categories, accountsById, categoriesById } = useLookups()
  const refundCategoryIds = (categories.data ?? []).filter((c) => c.is_refund).map((c) => c.id)
  const transactions = useTransactions({
    month,
    accountId,
    categoryId,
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
          (selecting || shownTransactions.length > 0) && (
            <button type="button" className="pill" onClick={toggleSelecting}>
              {selecting ? 'Listo' : 'Seleccionar'}
            </button>
          )
        }
      />

      <MonthStepper month={month} onChange={(value) => setParam('mes', value)} />

      <div className="pill-row">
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
        <PillButton
          label="Categoría"
          text={categoryName ?? 'Categoría'}
          onClick={() => setPickingCategory(true)}
        />
      </div>

      <CategorySheet
        open={pickingCategory}
        onClose={() => setPickingCategory(false)}
        title="Categoría"
        options={[...expenseCategories, ...incomeCategories]}
        groups={[
          { title: 'Gastos', options: expenseCategories },
          { title: 'Ingresos', options: incomeCategories },
        ]}
        recentIds={recentCategoryIds}
        noneLabel="Todas las categorías"
        value={categoryId ?? null}
        onChange={(id) => setParam('categoria', id ?? '')}
      />

      <SegmentedControl
        label="Tipo de movimiento"
        options={KIND_OPTIONS}
        value={kindParam}
        onChange={(value) => setParam('tipo', value)}
        fit
      />

      {transactions.isPending || transactions.error ? (
        <QueryState
          skeleton="days"
          error={transactions.error}
          onRetry={() => transactions.refetch()}
        />
      ) : shownTransactions.length === 0 ? (
        <p className="muted">No hay movimientos con estos filtros.</p>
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
