import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useDeleteTransaction } from '../../data/transactions'
import type { Transaction } from '../../lib/types'
import { UndoDeleteContext } from './undoContext'

/** How long "Deshacer" stays available. */
export const UNDO_MS = 5000

interface Pending {
  id: string
  timer: ReturnType<typeof setTimeout>
}

/**
 * Deleting from a swipe hides the row at once and shows "Movimiento
 * borrado · Deshacer". The real delete only runs when the notice goes away
 * (or right away if the app goes to the background, so it isn't lost).
 */
export function UndoDeleteProvider({ children }: { children: ReactNode }) {
  const remove = useDeleteTransaction()
  const removeAsync = remove.mutateAsync
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(new Set())
  // The newest one: the notice and its "Deshacer" are about it.
  const [latest, setLatest] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const pending = useRef(new Map<string, Pending>())

  const forget = useCallback((id: string) => {
    pending.current.delete(id)
    setPendingIds((ids) => {
      const next = new Set(ids)
      next.delete(id)
      return next
    })
    setLatest((current) => (current === id ? null : current))
  }, [])

  const commit = useCallback(
    (id: string) => {
      const item = pending.current.get(id)
      if (!item) return
      clearTimeout(item.timer)
      // The row stays hidden until the delete finishes, then the refetch
      // drops it; if it fails, it comes back with a notice.
      removeAsync(id)
        .catch(() => setFailed(true))
        .finally(() => forget(id))
    },
    [removeAsync, forget],
  )

  const deleteWithUndo = useCallback(
    (transaction: Transaction) => {
      const id = transaction.id
      if (pending.current.has(id)) return
      pending.current.set(id, { id, timer: setTimeout(() => commit(id), UNDO_MS) })
      setPendingIds((ids) => new Set(ids).add(id))
      setLatest(id)
      setFailed(false)
    },
    [commit],
  )

  function undo() {
    if (!latest) return
    const item = pending.current.get(latest)
    if (item) clearTimeout(item.timer)
    forget(latest)
  }

  // Leaving the app (or this layout) must not lose a delete in flight.
  useEffect(() => {
    const flush = () => {
      for (const id of [...pending.current.keys()]) commit(id)
    }
    const onVisibility = () => document.visibilityState === 'hidden' && flush()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [commit])

  useEffect(() => {
    if (!failed) return
    const timer = setTimeout(() => setFailed(false), UNDO_MS)
    return () => clearTimeout(timer)
  }, [failed])

  const api = useMemo(() => ({ pendingIds, deleteWithUndo }), [pendingIds, deleteWithUndo])

  return (
    <UndoDeleteContext.Provider value={api}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {latest && pendingIds.has(latest) ? (
          <div className="toast" key={latest}>
            <span className="toast__text">Movimiento borrado</span>
            <button type="button" className="toast__action" onClick={undo}>
              Deshacer
            </button>
          </div>
        ) : failed ? (
          <div className="toast">
            <span className="toast__text">No se pudo borrar. Revisa tu conexión.</span>
          </div>
        ) : null}
      </div>
    </UndoDeleteContext.Provider>
  )
}
