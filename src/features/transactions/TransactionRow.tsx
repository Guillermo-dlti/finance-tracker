import { Icon } from '../../components/Icon'
import { ListRow } from '../../components/ListRow'
import { SwipeRow } from '../../components/SwipeRow'
import { autoBudgetMonth, monthOf } from '../../lib/dates'
import { formatCents } from '../../lib/money'
import { monthLabel } from './budgetMonth'
import type { Account, Category, Transaction } from '../../lib/types'

interface TransactionRowProps {
  transaction: Transaction
  accountsById: Map<string, Account>
  categoriesById: Map<string, Category>
  onSelect: (transaction: Transaction) => void
  /** Swiping the row left deletes it (with undo) when given. */
  onDelete?: (transaction: Transaction) => void
  /** Selection mode: the row toggles (onSelect) and shows a check circle. */
  selected?: boolean
}

// Spending stays in the text color (docs/diseno.md).
const VALUE_CLASS = { expense: undefined, income: 'accent', transfer: 'muted' }

export function TransactionRow({
  transaction: t,
  accountsById,
  categoriesById,
  onSelect,
  onDelete,
  selected,
}: TransactionRowProps) {
  const category = t.category_id ? categoriesById.get(t.category_id) : undefined
  const account = accountsById.get(t.account_id)
  const toAccount = t.to_account_id ? accountsById.get(t.to_account_id) : undefined

  const isTransfer = t.type === 'transfer'
  const title = t.description || category?.name || (isTransfer ? 'Transferencia' : 'Movimiento')
  const subtitle = isTransfer
    ? `${account?.name ?? '?'} → ${toAccount?.name ?? '?'}`
    : [category && t.description ? category.name : null, account?.name].filter(Boolean).join(' · ')

  const sign = t.type === 'expense' ? '−' : t.type === 'income' ? '+' : ''
  const budgetMonth =
    t.type === 'income'
      ? t.budget_month
        ? monthOf(t.budget_month)
        : autoBudgetMonth(t.occurred_on, 'income', Boolean(category?.is_refund))
      : null
  const otherMonth = budgetMonth && budgetMonth !== monthOf(t.occurred_on) ? budgetMonth : null

  const row = (
    <ListRow
      title={title}
      subtitle={
        <>
          {otherMonth && <span className="row__tag">Para {monthLabel(otherMonth)}</span>}
          {subtitle}
        </>
      }
      value={`${sign}${formatCents(t.amount_cents)}`}
      valueClassName={VALUE_CLASS[t.type]}
      onClick={() => onSelect(t)}
      leading={
        selected !== undefined && (
          <span className="select-mark" data-on={selected || undefined} aria-hidden="true">
            <Icon name="check" size={14} strokeWidth={3} />
          </span>
        )
      }
      pressed={selected}
    />
  )
  if (!onDelete || selected !== undefined) return <li>{row}</li>
  return (
    <SwipeRow trailing={{ label: 'Borrar', tone: 'danger', onAction: () => onDelete(t) }}>
      {row}
    </SwipeRow>
  )
}
