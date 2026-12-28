import type { Database } from './database.types'

type Tables = Database['public']['Tables']

export type AccountType = 'cash' | 'debit' | 'credit'
export type CategoryKind = 'expense' | 'income'
export type TransactionType = 'expense' | 'income' | 'transfer'
export type TransactionStatus = 'confirmed' | 'pending_review' | 'discarded'
export type EmailImportStatus = 'imported' | 'unrecognized' | 'no_account' | 'ignored'
/** Automatic ways a movement arrives (transactions.sources). */
export type TransactionSource = 'gmail' | 'wallet' | 'notification'
/** System categories: "Préstamos" (loans) and "Cobro / Pago de deuda" (debt_settlement). */
export type CategoryRole = 'loans' | 'debt_settlement'
/** owed_to_me: the person owes you. i_owe: you owe the person. */
export type DebtDirection = 'owed_to_me' | 'i_owe'
/** What a debt you owe was: "un gasto mío" or "me prestaron dinero". */
export type IOweKind = 'expense' | 'borrowed'

/**
 * Part of a refund assigned to an expense category (transactions.refund_splits).
 * A type alias, not an interface, so it is assignable to the generated Json type.
 */
export type RefundSplit = {
  category_id: string
  amount_cents: number
}

/**
 * Part of an income that counts in another income category than its own
 * (transactions.income_parts): the "Cobro de deuda" of a payment that also pays
 * shared expenses, or what is left over after paying the debts.
 */
export type IncomePart = {
  category_id: string
  amount_cents: number
  /** "YYYY-MM-01"; missing or null is automatic. */
  budget_month?: string | null
}

// The generated types use `string` for text columns; narrow them here.
export type Account = Omit<Tables['accounts']['Row'], 'type'> & { type: AccountType }
export type Category = Omit<Tables['categories']['Row'], 'kind' | 'role'> & {
  kind: CategoryKind
  role: CategoryRole | null
}
/**
 * Any transaction row. Only pending_review rows may lack an amount (a card
 * payment imported from Gmail gets its amount on review) or an account (a
 * Wallet payment whose card has no mapping).
 */
export type ReviewTransaction = Omit<
  Tables['transactions']['Row'],
  'type' | 'status' | 'refund_splits' | 'income_parts' | 'sources'
> & {
  type: TransactionType
  status: TransactionStatus
  refund_splits: RefundSplit[]
  /** Missing is the same as none. */
  income_parts?: IncomePart[]
  sources: TransactionSource[]
}
/** A confirmed or manually entered transaction: it always has an amount and an account. */
export type Transaction = Omit<ReviewTransaction, 'amount_cents' | 'account_id'> & {
  amount_cents: number
  account_id: string
}
export type EmailImport = Omit<Tables['email_imports']['Row'], 'status'> & {
  status: EmailImportStatus
}
export type Person = Tables['people']['Row']
export type PersonSender = Tables['person_senders']['Row']
export type Debt = Omit<Tables['debts']['Row'], 'direction' | 'i_owe_kind'> & {
  direction: DebtDirection
  i_owe_kind: IOweKind | null
}
export type DebtPayment = Tables['debt_payments']['Row']

type Views = Database['public']['Views']
type NonNull<T> = { [K in keyof T]: NonNullable<T[K]> }

/** A debt with what was paid and what is pending (debt_balances view). */
export type DebtBalance = Omit<
  NonNull<Views['debt_balances']['Row']>,
  | 'direction'
  | 'i_owe_kind'
  | 'description'
  | 'transaction_id'
  | 'category_id'
  | 'transaction_description'
  | 'transaction_merchant'
  | 'transaction_category_id'
  | 'transaction_amount_cents'
> & {
  direction: DebtDirection
  i_owe_kind: IOweKind | null
  description: string | null
  transaction_id: string | null
  category_id: string | null
  transaction_description: string | null
  transaction_merchant: string | null
  transaction_category_id: string | null
  transaction_amount_cents: number | null
}
/** What a person owes you and what you owe them, pending (person_balances view). */
export type PersonBalance = NonNull<Views['person_balances']['Row']>

export type AccountInput = Pick<
  Account,
  'name' | 'type' | 'initial_balance_cents' | 'last_four' | 'statement_day'
>
export type CategoryInput = Pick<
  Category,
  'name' | 'kind' | 'is_refund' | 'is_fixed'
>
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
  | 'refund_splits'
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
