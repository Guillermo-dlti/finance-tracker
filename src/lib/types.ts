import type { Database } from './database.types'

type Tables = Database['public']['Tables']

export type AccountType = 'cash' | 'debit' | 'credit'
export type CategoryKind = 'expense' | 'income'
export type TransactionType = 'expense' | 'income' | 'transfer'
export type TransactionStatus = 'confirmed' | 'pending_review' | 'discarded'

// The generated types use `string` for text columns; narrow them here.
export type Account = Omit<Tables['accounts']['Row'], 'type'> & { type: AccountType }
export type Category = Omit<Tables['categories']['Row'], 'kind'> & { kind: CategoryKind }
export type Transaction = Omit<Tables['transactions']['Row'], 'type' | 'status'> & {
  type: TransactionType
  status: TransactionStatus
}

export type AccountInput = Pick<
  Account,
  'name' | 'type' | 'initial_balance_cents' | 'last_four' | 'statement_day'
>
export type CategoryInput = Pick<Category, 'name' | 'kind' | 'icon' | 'color'>
export type TransactionInput = Pick<
  Transaction,
  | 'type'
  | 'amount_cents'
  | 'occurred_on'
  | 'account_id'
  | 'to_account_id'
  | 'category_id'
  | 'description'
  | 'note'
>

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: 'Efectivo',
  debit: 'Débito',
  credit: 'Crédito',
}

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  expense: 'Gasto',
  income: 'Ingreso',
  transfer: 'Transferencia',
}
