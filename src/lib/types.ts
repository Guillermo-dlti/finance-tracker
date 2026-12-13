import type { Database } from './database.types'

type Tables = Database['public']['Tables']

export type AccountType = 'cash' | 'debit' | 'credit'
export type CategoryKind = 'expense' | 'income'
export type TransactionType = 'expense' | 'income' | 'transfer'
export type TransactionStatus = 'confirmed' | 'pending_review' | 'discarded'
export type EmailImportStatus = 'imported' | 'unrecognized' | 'no_account'

// The generated types use `string` for text columns; narrow them here.
export type Account = Omit<Tables['accounts']['Row'], 'type'> & { type: AccountType }
export type Category = Omit<Tables['categories']['Row'], 'kind'> & { kind: CategoryKind }
/**
 * Any transaction row. Only pending_review rows may lack an amount (a card
 * payment imported from Gmail gets its amount on review).
 */
export type ReviewTransaction = Omit<Tables['transactions']['Row'], 'type' | 'status'> & {
  type: TransactionType
  status: TransactionStatus
}
/** A confirmed or manually entered transaction: it always has an amount. */
export type Transaction = Omit<ReviewTransaction, 'amount_cents'> & { amount_cents: number }
export type EmailImport = Omit<Tables['email_imports']['Row'], 'status'> & {
  status: EmailImportStatus
}

export type AccountInput = Pick<
  Account,
  'name' | 'type' | 'initial_balance_cents' | 'last_four' | 'statement_day'
>
export type CategoryInput = Pick<Category, 'name' | 'kind' | 'icon' | 'color' | 'is_refund'>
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
  | 'budget_month'
  | 'covers_category_id'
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
