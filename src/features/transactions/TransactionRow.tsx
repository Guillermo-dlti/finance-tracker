import { formatCents } from '../../lib/money'
import type { Account, Category, Transaction } from '../../lib/types'

interface TransactionRowProps {
  transaction: Transaction
  accountsById: Map<string, Account>
  categoriesById: Map<string, Category>
  onSelect: (transaction: Transaction) => void
}

export function TransactionRow({
  transaction: t,
  accountsById,
  categoriesById,
  onSelect,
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

  return (
    <li>
      <button type="button" className="tx-row" onClick={() => onSelect(t)}>
        <span
          className="tx-row__icon"
          style={{ background: isTransfer ? 'var(--color-surface)' : `${category?.color ?? '#6b7280'}22` }}
          aria-hidden="true"
        >
          {isTransfer ? '⇄' : (category?.icon ?? '•')}
        </span>
        <span className="tx-row__text">
          <span className="tx-row__title">{title}</span>
          <span className="tx-row__subtitle">{subtitle}</span>
        </span>
        <span className={`tx-row__amount tx-row__amount--${t.type}`}>
          {sign}
          {formatCents(t.amount_cents)}
        </span>
      </button>
    </li>
  )
}
