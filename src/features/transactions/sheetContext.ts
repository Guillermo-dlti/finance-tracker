import { createContext, useContext } from 'react'
import type { Transaction } from '../../lib/types'
import type { EntryPrefill } from '../people/debtEntry'

export interface TransactionSheetApi {
  /**
   * Opens the quick-entry sheet; pass a transaction to edit it, or a prefill
   * to start a new one from a person ("Le presté", "Te pagó").
   */
  openTransactionSheet: (transaction?: Transaction, prefill?: EntryPrefill) => void
}

export const TransactionSheetContext = createContext<TransactionSheetApi | null>(null)

export function useTransactionSheet(): TransactionSheetApi {
  const value = useContext(TransactionSheetContext)
  if (!value) throw new Error('useTransactionSheet must be used inside <TransactionSheetProvider>')
  return value
}
