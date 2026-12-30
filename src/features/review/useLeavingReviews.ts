import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReviewTransaction } from '../../lib/types'

/** How long a reviewed card takes to fold away (--dur-collapse in tokens.css). */
export const COLLAPSE_MS = 250

interface Leaving {
  transaction: ReviewTransaction
  /** Folded all the way: no longer drawn. */
  folded: boolean
}

/** Same order as usePendingReview: newest first. */
function newestFirst(a: ReviewTransaction, b: ReviewTransaction) {
  if (a.occurred_on !== b.occurred_on) return a.occurred_on < b.occurred_on ? 1 : -1
  if (a.created_at !== b.created_at) return a.created_at < b.created_at ? 1 : -1
  return 0
}

/**
 * Cards already confirmed or discarded that are still folding away. They stay
 * drawn in their place until the animation ends, whether or not the refetch
 * has dropped them from `items` by then.
 */
export function useLeavingReviews(items: ReviewTransaction[]) {
  const [leaving, setLeaving] = useState<ReadonlyMap<string, Leaving>>(() => new Map())
  // Bumped when "Deshacer" brings a card back, so it is drawn anew.
  const [returns, setReturns] = useState<ReadonlyMap<string, number>>(() => new Map())
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())

  useEffect(() => {
    const running = timers.current
    return () => running.forEach(clearTimeout)
  }, [])

  const leave = useCallback((transaction: ReviewTransaction) => {
    const { id } = transaction
    const entry = { transaction, folded: false }
    setLeaving((prev) => new Map(prev).set(id, entry))
    const timer = setTimeout(() => {
      timers.current.delete(timer)
      setLeaving((prev) =>
        // Not if it came back (or left again) meanwhile.
        prev.get(id) === entry ? new Map(prev).set(id, { ...entry, folded: true }) : prev,
      )
    }, COLLAPSE_MS)
    timers.current.add(timer)
  }, [])

  const comeBack = useCallback((ids: string[]) => {
    setLeaving((prev) => new Map([...prev].filter(([id]) => !ids.includes(id))))
    setReturns((prev) => {
      const next = new Map(prev)
      for (const id of ids) next.set(id, (next.get(id) ?? 0) + 1)
      return next
    })
  }, [])

  const listed = new Set(items.map((t) => t.id))
  const dropped = [...leaving.values()].filter((l) => !l.folded && !listed.has(l.transaction.id))
  const drawn = items.filter((t) => !leaving.get(t.id)?.folded)

  return {
    /** Still to review. */
    pending: items.filter((t) => !leaving.has(t.id)),
    /** To draw: the pending ones and those folding away. */
    shown:
      dropped.length > 0
        ? [...drawn, ...dropped.map((l) => l.transaction)].sort(newestFirst)
        : drawn,
    isLeaving: (id: string) => leaving.has(id),
    keyOf: (id: string) => `${id}:${returns.get(id) ?? 0}`,
    leave,
    comeBack,
  }
}
