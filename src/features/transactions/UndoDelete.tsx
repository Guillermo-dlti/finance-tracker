import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useDeleteEmailImports } from '../../data/review'
import { useDeleteTransaction } from '../../data/transactions'
import { dbErrorMessage } from '../../lib/dbErrors'
import type { Transaction } from '../../lib/types'
import { UndoDeleteContext } from './undoContext'

/** How long "Deshacer" stays available. */
export const UNDO_MS = 5000

/** One delete waiting out its undo delay: the rows it hides and what runs at the end. */
interface Pending {
  key: string
  ids: string[]
  notice: string
  run: () => Promise<unknown>
  timer: ReturnType<typeof setTimeout>
}

function emailsNotice(count: number) {
  return count === 1 ? 'Correo borrado' : `${count} correos borrados`
}

/**
 * Deleting from a swipe hides the row at once and shows "Movimiento
 * borrado · Deshacer". The real delete only runs when the notice goes away
 * (or right away if the app goes to the background, so it isn't lost).
 * Emails of Correos de Gmail go the same way, several at a time.
 * Por revisar saves first and only offers to revert it (`offerUndo`).
 */
export function UndoDeleteProvider({ children }: { children: ReactNode }) {
  const remove = useDeleteTransaction()
  const removeAsync = remove.mutateAsync
  const removeEmails = useDeleteEmailImports()
  const removeEmailsAsync = removeEmails.mutateAsync
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(new Set())
  // The newest one: the notice and its "Deshacer" are about it.
  const [latest, setLatest] = useState<{ key: string; notice: string } | null>(null)
  // Something already saved that can be reverted while its notice shows.
  const [saved, setSaved] = useState<{
    key: number
    notice: string
    undo: () => Promise<unknown>
  } | null>(null)
  const savedCount = useRef(0)
  // Why the last delete (or undo) failed, shown in place of the notice.
  const [failed, setFailed] = useState<string | null>(null)
  const pending = useRef(new Map<string, Pending>())

  const forget = useCallback((key: string) => {
    const item = pending.current.get(key)
    pending.current.delete(key)
    if (item) {
      setPendingIds((ids) => {
        const next = new Set(ids)
        for (const id of item.ids) next.delete(id)
        return next
      })
    }
    setLatest((current) => (current?.key === key ? null : current))
  }, [])

  const commit = useCallback(
    (key: string) => {
      const item = pending.current.get(key)
      if (!item) return
      clearTimeout(item.timer)
      // The rows stay hidden until the delete finishes, then the refetch
      // drops them; if it fails, they come back with a notice.
      item
        .run()
        .catch((error: unknown) => setFailed(deleteFailedMessage(error)))
        .finally(() => forget(key))
    },
    [forget],
  )

  const schedule = useCallback(
    (ids: string[], notice: string, run: () => Promise<unknown>) => {
      if (ids.length === 0 || ids.some((id) => pending.current.has(id))) return
      // Keyed by its first id: ids never repeat across rows.
      const key = ids[0]
      pending.current.set(key, {
        key,
        ids,
        notice,
        run,
        timer: setTimeout(() => commit(key), UNDO_MS),
      })
      setPendingIds((current) => new Set([...current, ...ids]))
      setLatest({ key, notice })
      setSaved(null)
      setFailed(null)
    },
    [commit],
  )

  const deleteWithUndo = useCallback(
    (transaction: Transaction) =>
      schedule([transaction.id], 'Movimiento borrado', () => removeAsync(transaction.id)),
    [schedule, removeAsync],
  )

  const deleteEmailsWithUndo = useCallback(
    (ids: string[]) => schedule(ids, emailsNotice(ids.length), () => removeEmailsAsync(ids)),
    [schedule, removeEmailsAsync],
  )

  const offerUndo = useCallback((notice: string, undo: () => Promise<unknown>) => {
    savedCount.current += 1
    setSaved({ key: savedCount.current, notice, undo })
    setLatest(null)
    setFailed(null)
  }, [])

  function undoSaved() {
    if (!saved) return
    setSaved(null)
    saved.undo().catch(() => setFailed('No se pudo deshacer. Revisa tu conexión.'))
  }

  function undo() {
    if (!latest) return
    const item = pending.current.get(latest.key)
    if (item) clearTimeout(item.timer)
    forget(latest.key)
  }

  // Leaving the app (or this layout) must not lose a delete in flight.
  useEffect(() => {
    const flush = () => {
      for (const key of [...pending.current.keys()]) commit(key)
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
    if (!saved) return
    const timer = setTimeout(() => setSaved(null), UNDO_MS)
    return () => clearTimeout(timer)
  }, [saved])

  useEffect(() => {
    if (!failed) return
    const timer = setTimeout(() => setFailed(null), UNDO_MS)
    return () => clearTimeout(timer)
  }, [failed])

  const api = useMemo(
    () => ({ pendingIds, deleteWithUndo, deleteEmailsWithUndo, offerUndo }),
    [pendingIds, deleteWithUndo, deleteEmailsWithUndo, offerUndo],
  )

  return (
    <UndoDeleteContext.Provider value={api}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {latest && pendingIds.has(latest.key) ? (
          <div className="toast" key={latest.key}>
            <span className="toast__text">{latest.notice}</span>
            <button type="button" className="toast__action" onClick={undo}>
              Deshacer
            </button>
          </div>
        ) : saved ? (
          <div className="toast" key={`saved-${saved.key}`}>
            <span className="toast__text">{saved.notice}</span>
            <button type="button" className="toast__action" onClick={undoSaved}>
              Deshacer
            </button>
          </div>
        ) : failed ? (
          <div className="toast">
            <span className="toast__text">{failed}</span>
          </div>
        ) : null}
      </div>
    </UndoDeleteContext.Provider>
  )
}

/**
 * A refused delete (an expense with payments from people) says why; anything
 * else is most likely the connection.
 */
function deleteFailedMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code
  return code === '23503' ? dbErrorMessage(error) : 'No se pudo borrar. Revisa tu conexión.'
}
