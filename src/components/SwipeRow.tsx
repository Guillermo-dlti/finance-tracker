import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'

export interface SwipeAction {
  label: string
  tone: 'danger' | 'accent' | 'neutral'
  /**
   * Runs once the row has slid away. Returning false (or a promise of
   * false) brings the row back with a shake: the action could not be done.
   */
  onAction: () => boolean | void | Promise<boolean | void>
}

/** Past this share of the width, letting go runs the action. */
const FULL_SWIPE = 0.45
/** A shorter swipe leaves the action button showing, this wide. */
const OPEN_WIDTH = 92
const AXIS_LOCK = 10

/** Sent when a row starts sliding, so any other open row closes. */
const OPENING = 'swiperow:opening'

const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * A list row that slides sideways to show an action behind it, like iOS
 * Mail: swipe left for `trailing` (e.g. delete), right for `leading` (e.g.
 * confirm). A full swipe runs it; a shorter one leaves its button showing.
 * Every action also has a regular button elsewhere for touch-free use.
 */
export function SwipeRow({
  leading,
  trailing,
  disabled = false,
  as: Tag = 'li',
  className,
  children,
}: {
  leading?: SwipeAction
  trailing?: SwipeAction
  disabled?: boolean
  as?: 'li' | 'div'
  className?: string
  children: ReactNode
}) {
  const rootRef = useRef<HTMLElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; from: number; axis: 'x' | 'y' | null } | null>(null)
  const offset = useRef(0)
  const moved = useRef(false)
  // Which side is showing; drives the colored backdrop and its label.
  const [side, setSide] = useState<'leading' | 'trailing' | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const onOpening = (e: Event) => {
      const content = contentRef.current
      if (!content || (e as CustomEvent).detail === content || offset.current === 0) return
      offset.current = 0
      content.style.transition = ''
      content.style.transform = ''
      setSide(null)
    }
    window.addEventListener(OPENING, onOpening)
    return () => window.removeEventListener(OPENING, onOpening)
  }, [])

  function place(x: number, animate: boolean) {
    const content = contentRef.current
    if (!content) return
    offset.current = x
    content.style.transition = animate ? '' : 'none'
    content.style.transform = x ? `translateX(${x}px)` : ''
    // The colored backdrop only covers what the row has uncovered (plus the
    // corner radius), so it never peeks out at the rounded corners.
    rootRef.current?.style.setProperty('--reveal', `${Math.abs(x)}px`)
    setSide(x > 0 ? 'leading' : x < 0 ? 'trailing' : null)
  }

  function close() {
    place(0, true)
  }

  function shake() {
    if (prefersReducedMotion()) return
    contentRef.current?.animate?.(
      [{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }],
      { duration: 300, easing: 'ease-out' },
    )
  }

  async function run(which: 'leading' | 'trailing') {
    const action = which === 'leading' ? leading : trailing
    const width = contentRef.current?.offsetWidth || 360
    if (!action) return close()
    setBusy(true)
    // Slide all the way out first; the action runs once it is gone.
    place(which === 'leading' ? width : -width, true)
    await new Promise((ok) => setTimeout(ok, prefersReducedMotion() ? 0 : 200))
    let done: boolean | void = undefined
    try {
      done = await action.onAction()
    } catch {
      done = false
    }
    setBusy(false)
    if (done === false) {
      place(0, true)
      shake()
    }
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (disabled || busy || (e.pointerType === 'mouse' && e.button !== 0)) return
    // Typing and picking stay with the fields.
    if ((e.target as HTMLElement).closest('input, textarea, select')) return
    drag.current = { x: e.clientX, y: e.clientY, from: offset.current, axis: null }
    moved.current = false
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.axis) {
      if (Math.abs(dx) < AXIS_LOCK && Math.abs(dy) < AXIS_LOCK) return
      d.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      if (d.axis === 'y') return
      window.dispatchEvent(new CustomEvent(OPENING, { detail: contentRef.current }))
      moved.current = true
      try {
        // Keep getting the moves even if the finger leaves the element.
        e.currentTarget.setPointerCapture?.(e.pointerId)
      } catch {
        // The pointer is already gone: nothing to keep.
      }
    }
    if (d.axis !== 'x') return
    let x = d.from + dx
    // No action on a side: it only gives a little, like a rubber band.
    if ((x > 0 && !leading) || (x < 0 && !trailing)) x = x / 6
    place(x, false)
  }

  function onPointerUp() {
    const d = drag.current
    drag.current = null
    if (!d || d.axis !== 'x') return
    const x = offset.current
    const width = contentRef.current?.offsetWidth || 360
    if (x > 0 && leading && x > width * FULL_SWIPE) return void run('leading')
    if (x < 0 && trailing && -x > width * FULL_SWIPE) return void run('trailing')
    if (x > OPEN_WIDTH / 2 && leading) return place(OPEN_WIDTH, true)
    if (x < -OPEN_WIDTH / 2 && trailing) return place(-OPEN_WIDTH, true)
    close()
  }

  const shown = side === 'leading' ? leading : side === 'trailing' ? trailing : undefined

  return (
    <Tag
      ref={rootRef as never}
      className={['swipe-row', className].filter(Boolean).join(' ')}
    >
      {shown && (
        <div className={`swipe-row__backdrop swipe-row__backdrop--${side} swipe-row__backdrop--${shown.tone}`}>
          <button
            type="button"
            className="swipe-row__action"
            tabIndex={-1}
            onClick={() => side && void run(side)}
          >
            {shown.label}
          </button>
        </div>
      )}
      <div
        ref={contentRef}
        className="swipe-row__content"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        // A swipe is not a tap: keep the row from opening when it ends.
        onClickCapture={(e) => {
          if (moved.current) {
            e.preventDefault()
            e.stopPropagation()
            moved.current = false
          } else if (offset.current !== 0) {
            e.preventDefault()
            e.stopPropagation()
            close()
          }
        }}
      >
        {children}
      </div>
    </Tag>
  )
}
