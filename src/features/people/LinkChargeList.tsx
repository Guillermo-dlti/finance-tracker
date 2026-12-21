import { useState } from 'react'
import { GroupedSection } from '../../components/GroupedSection'
import { Icon } from '../../components/Icon'
import { MonthStepper } from '../../components/MonthStepper'
import { QueryState } from '../../components/QueryState'
import { useLookups } from '../../data/lookups'
import { useMonthExpensesWithDebts } from '../../data/people'
import { useMonthRange } from '../../data/totals'
import { currentMonth, formatDayHeading, todayLocal } from '../../lib/dates'
import type { Transaction } from '../../lib/types'
import { TransactionRow } from '../transactions/TransactionRow'
import { groupByDay } from '../transactions/groupByDay'
import { linkableExpenses } from './linkCharge'

/**
 * "Ligar un cargo": my confirmed expenses of a month that the person could
 * owe part of, with a search by description. Picking one hands it to the
 * quick entry form ("¿Alguien te debe parte?" with the person chosen).
 */
export function LinkCharge({
  personId,
  onPick,
}: {
  personId: string
  onPick: (expense: Transaction) => void
}) {
  const range = useMonthRange()
  const [month, setMonth] = useState(currentMonth)
  const [search, setSearch] = useState('')
  const data = useMonthExpensesWithDebts(month)
  const { accountsById, categoriesById } = useLookups()
  const today = todayLocal()

  const expenses = data.data
    ? linkableExpenses({
        transactions: data.data.expenses,
        shares: data.data.shares,
        paidTransactionIds: data.data.paidTransactionIds,
        personId,
        search,
      })
    : []

  return (
    <div className="form link-charge">
      <MonthStepper month={month} onChange={setMonth} min={range.min} max={range.max} />
      <label className="search-field">
        <Icon name="search" size={18} />
        <input
          className="search-field__input"
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          placeholder="Buscar por descripción"
          aria-label="Buscar por descripción"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      {data.isPending || data.error ? (
        <QueryState skeleton="days" error={data.error} onRetry={() => data.refetch()} />
      ) : expenses.length === 0 ? (
        <p className="muted">
          {search.trim() ? 'Ningún cargo coincide con la búsqueda.' : 'No hay cargos para ligar en este mes.'}
        </p>
      ) : (
        <div className="stack reveal">
          {groupByDay(expenses).map(([day, items]) => (
            <GroupedSection key={day} title={formatDayHeading(day, today)} as="ul">
              {items.map((t) => (
                <TransactionRow
                  key={t.id}
                  transaction={t}
                  accountsById={accountsById}
                  categoriesById={categoriesById}
                  onSelect={onPick}
                />
              ))}
            </GroupedSection>
          ))}
        </div>
      )}
    </div>
  )
}
