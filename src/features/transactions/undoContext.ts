import { createContext, useContext } from 'react'
import type { Transaction } from '../../lib/types'

export interface UndoDeleteApi {
  /** Ids deleted with undo still pending: lists leave them out. */
  pendingIds: ReadonlySet<string>
  /** Hides the transaction now and deletes it unless undone within the delay. */
  deleteWithUndo: (transaction: Transaction) => void
}

export const UndoDeleteContext = createContext<UndoDeleteApi>({
  pendingIds: new Set(),
  deleteWithUndo: () => {},
})

export function useUndoDelete() {
  return useContext(UndoDeleteContext)
}

/** The transactions of a list minus those waiting to be deleted. */
export function useVisibleTransactions<T extends { id: string }>(list: T[]): T[] {
  const { pendingIds } = useUndoDelete()
  return pendingIds.size === 0 ? list : list.filter((t) => !pendingIds.has(t.id))
}
