import { createContext, useContext } from 'react'
import type { Transaction } from '../../lib/types'

export interface TransactionSheetApi {
  /** Opens the quick-entry sheet; pass a transaction to edit it. */
  openTransactionSheet: (transaction?: Transaction) => void
}

export const TransactionSheetContext = createContext<TransactionSheetApi | null>(null)

export function useTransactionSheet(): TransactionSheetApi {
  const value = useContext(TransactionSheetContext)
  if (!value) throw new Error('useTransactionSheet must be used inside <TransactionSheetProvider>')
  return value
}
