import { createContext, useContext } from 'react'
import type { Transaction } from '../../lib/types'

export interface UndoDeleteApi {
  /** Ids deleted with undo still pending: lists leave them out. */
  pendingIds: ReadonlySet<string>
  /** Hides the transaction now and deletes it unless undone within the delay. */
  deleteWithUndo: (transaction: Transaction) => void
  /** The same for email log rows (Correos de Gmail): one notice for all of them. */
  deleteEmailsWithUndo: (ids: string[]) => void
}

export const UndoDeleteContext = createContext<UndoDeleteApi>({
  pendingIds: new Set(),
  deleteWithUndo: () => {},
  deleteEmailsWithUndo: () => {},
})

export function useUndoDelete() {
  return useContext(UndoDeleteContext)
}

/** The rows of a list (transactions, emails) minus those waiting to be deleted. */
export function useVisibleTransactions<T extends { id: string }>(list: T[]): T[] {
  const { pendingIds } = useUndoDelete()
  return pendingIds.size === 0 ? list : list.filter((t) => !pendingIds.has(t.id))
}

