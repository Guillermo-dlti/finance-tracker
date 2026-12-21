import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { radioTabIndex } from './radioKeys'
import { indexAt, lensLeft, nextIndex, type Segment } from './segmented'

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
 * iOS 26 segmented control (Fitness's D / W / M / 6M / Y): a glass capsule
 * with a glass lens over the chosen option that springs to a tapped one.
 * Pressing the lens, or dragging sideways anywhere, scrubs: the lens swells
 * and follows the finger, the option under it lights up, and on release it
 * settles on the nearest option, which is only then reported to `onChange`.
 * A vertical drag is left to the page's scroll (touch-action: pan-y).
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  size = 'regular',
  fit = false,
  className,
}: {
  options: readonly { value: T; label: string }[]
  /** The chosen option; null (or a value not in `options`) when none is. */
  value: T | null
  onChange: (value: T) => void
  /** Accessible name of the radio group. */
  label: string
  /** "small" fits beside a row's title (32 px instead of 40 px). */
  size?: 'regular' | 'small'
  /** Each option as wide as its text, instead of equal widths. */
  fit?: boolean
  className?: string
  /** Old prop: every control is a radio group now. */
  radio?: boolean
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([])
  const [segments, setSegments] = useState<Segment[]>([])
  // The lens only springs once it has a place: never from 0 on the first paint.
  const [ready, setReady] = useState(false)
  const [scrub, setScrub] = useState<Scrub | null>(null)
  const scrubRef = useRef<Scrub | null>(null)
  // A scrub ends with a click on the option under the finger: skip it.
  const skipClick = useRef(false)

  const selected = options.findIndex((o) => o.value === value)

  const measure = useCallback(() => {
    const next = optionRefs.current
      .slice(0, options.length)
      .map((el) => ({ left: el?.offsetLeft ?? 0, width: el?.offsetWidth ?? 0 }))
    setSegments((prev) =>
      prev.length === next.length &&
      prev.every((s, i) => s.left === next[i].left && s.width === next[i].width)
        ? prev
        : next,
    )
  }, [options.length])

  useLayoutEffect(() => {
    measure()
    const root = rootRef.current
    if (!root || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    return () => observer.disconnect()
  }, [measure, options])

  const measured = segments.length === options.length && segments.some((s) => s.width > 0)
  useLayoutEffect(() => {
    if (!measured || ready) return
    const frame = requestAnimationFrame(() => setReady(true))
    return () => cancelAnimationFrame(frame)
  }, [measured, ready])

  function setScrubState(next: Scrub | null) {
    scrubRef.current = next
    setScrub(next)
  }

  function localX(event: PointerEvent) {
    return event.clientX - (rootRef.current?.getBoundingClientRect().left ?? 0)
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || !measured) return
    const x = localX(event)
    const onLens = selected >= 0 && indexAt(x, segments) === selected
    const next = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, x, active: onLens }
    if (onLens) rootRef.current?.setPointerCapture?.(event.pointerId)
    setScrubState(next)
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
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

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const current = scrubRef.current
    if (!current || event.pointerId !== current.pointerId) return
    setScrubState(null)
    if (!current.active) return // a tap: the option's click chooses it
    skipClick.current = true
    window.setTimeout(() => (skipClick.current = false), 300)
    const index = indexAt(localX(event), segments)
    if (index >= 0 && index !== selected) onChange(options[index].value)
  }

  // The browser took the gesture (a vertical scroll) or capture was lost:
  // everything goes back as it was, nothing is chosen.
  function onPointerCancel() {
    if (scrubRef.current) setScrubState(null)
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    // From the focused option, like native radios (the choice may lag behind).
    const focused = optionRefs.current.indexOf(document.activeElement as HTMLButtonElement)
    const index = nextIndex(focused >= 0 ? focused : selected, event.key, options.length)
    if (index === null) return
    event.preventDefault()
    optionRefs.current[index]?.focus()
    if (index !== selected) onChange(options[index].value)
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

  const anyChecked = selected >= 0
  return (
    <div
      ref={rootRef}
      className={[
        'seg',
        size === 'small' && 'seg--small',
        fit && 'seg--fit',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      role="radiogroup"
      aria-label={label}
      data-ready={ready || undefined}
      data-scrubbing={scrubbing ? '' : undefined}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onLostPointerCapture={onPointerCancel}
    >
      {lens && (
        <span
          className="seg__lens"
          aria-hidden="true"
          style={{ transform: `translateX(${lens.left}px)`, width: lens.width }}
        >
          <span className="seg__lens-glass" />
        </span>
      )}
      {options.map((o, i) => (
        <button
          key={o.value}
          ref={(el) => {
            optionRefs.current[i] = el
          }}
          type="button"
          className="seg__option"
          role="radio"
          aria-checked={i === selected}
          tabIndex={radioTabIndex(i === selected, i, anyChecked)}
          data-lit={i === hover || undefined}
          onClick={() => {
            if (skipClick.current) return
            if (i !== selected) onChange(o.value)
          }}
        >
          <span className="seg__text" data-label={o.label}>
            {o.label}
          </span>
        </button>
      ))}
    </div>
  )
}
