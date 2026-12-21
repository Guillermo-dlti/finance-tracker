import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type MutableRefObject,
  type PointerEvent,
} from 'react'
import { indexAt, lensLeft, type Segment } from './segmented'

/** Sideways travel (px) that turns a press into a scrub. */
const SCRUB_SLOP = 6

interface Scrub {
  pointerId: number
  startX: number
  startY: number
  /** Finger position from the control's left edge. */
  x: number
  /** Following the finger (else still a possible tap or a vertical scroll). */
  active: boolean
}

/**
 * The glass lens shared by the SegmentedControl and the TabBar: measures the
 * items, places the lens on the chosen one (springing only after the first
 * paint) and runs the scrub gesture. Pressing the lens, or dragging sideways
 * anywhere, makes the lens follow the finger and light up the item under it;
 * on release `onCommit` gets the nearest item, never on every step.
 * A vertical drag is left to the page (the root needs touch-action: pan-y).
 */
export function useLensScrub({
  count,
  selected,
  itemRefs,
  measureKey,
  onCommit,
}: {
  count: number
  /** The chosen item, or -1 for none (then there is no lens). */
  selected: number
  itemRefs: MutableRefObject<(HTMLElement | null)[]>
  /** Measure again when this changes (e.g. the options). */
  measureKey?: unknown
  /** The item the finger was released on, only when it is not `selected`. */
  onCommit: (index: number) => void
}) {
  const rootRef = useRef<HTMLElement>(null)
  const [segments, setSegments] = useState<Segment[]>([])
  // The lens only springs once it has a place: never from 0 on the first paint.
  const [ready, setReady] = useState(false)
  const [scrub, setScrub] = useState<Scrub | null>(null)
  const scrubRef = useRef<Scrub | null>(null)
  // A scrub ends with a click on the item under the finger: skip it.
  const skipClick = useRef(false)

  const measure = useCallback(() => {
    const next = itemRefs.current
      .slice(0, count)
      .map((el) => ({ left: el?.offsetLeft ?? 0, width: el?.offsetWidth ?? 0 }))
    setSegments((prev) =>
      prev.length === next.length &&
      prev.every((s, i) => s.left === next[i].left && s.width === next[i].width)
        ? prev
        : next,
    )
  }, [count, itemRefs])

  useLayoutEffect(() => {
    measure()
    const root = rootRef.current
    if (!root || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    return () => observer.disconnect()
  }, [measure, measureKey])

  const measured = segments.length === count && segments.some((s) => s.width > 0)
  useLayoutEffect(() => {
    if (!measured || ready) return
    const frame = requestAnimationFrame(() => setReady(true))
    return () => cancelAnimationFrame(frame)
  }, [measured, ready])

  function setScrubState(next: Scrub | null) {
    scrubRef.current = next
    setScrub(next)
  }

  /** Same origin as `offsetLeft`: from the root's padding edge (inside its border). */
  function localX(event: PointerEvent) {
    const root = rootRef.current
    return root ? event.clientX - root.getBoundingClientRect().left - root.clientLeft : 0
  }

  function onPointerDown(event: PointerEvent<HTMLElement>) {
    if (!event.isPrimary || event.button !== 0 || !measured) return
    const x = localX(event)
    const onLens = selected >= 0 && indexAt(x, segments) === selected
    const next = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, x, active: onLens }
    if (onLens) rootRef.current?.setPointerCapture?.(event.pointerId)
    setScrubState(next)
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    const current = scrubRef.current
    if (!current || event.pointerId !== current.pointerId) return
    const x = localX(event)
    if (current.active) {
      setScrubState({ ...current, x })
      return
    }
    const dx = Math.abs(event.clientX - current.startX)
    const dy = Math.abs(event.clientY - current.startY)
    if (dx > SCRUB_SLOP && dx > dy) {
      rootRef.current?.setPointerCapture?.(event.pointerId)
      setScrubState({ ...current, x, active: true })
    } else if (dy > SCRUB_SLOP) {
      // A vertical drag: the page scrolls, this is no longer a press.
      setScrubState(null)
    }
  }

  function onPointerUp(event: PointerEvent<HTMLElement>) {
    const current = scrubRef.current
    if (!current || event.pointerId !== current.pointerId) return
    setScrubState(null)
    if (!current.active) return // a tap: the item's own click chooses it
    skipClick.current = true
    window.setTimeout(() => (skipClick.current = false), 300)
    const index = indexAt(localX(event), segments)
    if (index >= 0 && index !== selected) onCommit(index)
  }

  // The browser took the gesture (a vertical scroll) or capture was lost:
  // everything goes back as it was, nothing is chosen.
  function onPointerCancel() {
    if (scrubRef.current) setScrubState(null)
  }

  const scrubbing = scrub?.active ? scrub : null
  const hover = scrubbing ? indexAt(scrubbing.x, segments) : selected
  let lens: { left: number; width: number } | null = null
  if (measured && hover >= 0) {
    const width = segments[hover].width
    lens = scrubbing
      ? { left: lensLeft(scrubbing.x, width, segments), width }
      : { left: segments[hover].left, width }
  }

  return {
    rootRef,
    ready,
    scrubbing: scrubbing !== null,
    /** The item under the finger while scrubbing, else the chosen one. */
    hover,
    lens,
    skipClick,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onLostPointerCapture: onPointerCancel },
  }
}
