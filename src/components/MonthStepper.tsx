import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { useMonthsWithData, type MonthMarks } from '../data/totals'
import { Icon } from './Icon'
import {
  canShowYear,
  centerAt,
  dragPosition,
  isSingleMonth,
  monthFromIndex,
  monthIndex,
  monthTitle,
  releaseMonth,
  slotPose,
  stepMonth,
  stripCenters,
  yearCells,
  type MonthBounds,
} from './months'
import { Sheet } from './Sheet'

/** Space (px) between two month names of the strip. */
const GAP = 12
/**
 * Names are spaced as if a bit smaller than they are: the neighbors shrink
 * toward their centers, and this keeps them peeking into the window.
 */
const SPACING_SCALE = 0.91
/** Sizes when they can't be measured (tests). */
const WINDOW = 170
const NAME = 112
/** Sideways travel (px) that turns a press into a drag. */
const DRAG_SLOP = 6
/** The strip settling on a month (--ease-card). */
const SETTLE_MS = 480
const SETTLE = `${SETTLE_MS}ms cubic-bezier(0.2, 0.85, 0.25, 1)`

interface Drag {
  pointerId: number
  x: number
  y: number
  t: number
  dx: number
  /** px per ms, positive to the right. */
  speed: number
  active: boolean
}

function centersOf(widths: number[]): number[] {
  return stripCenters(
    widths.map((w) => w * SPACING_SCALE),
    GAP,
  )
}

function reducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

/**
 * Month selector under a large title: ‹ [strip of months] ›. Dragging the
 * strip sideways follows the finger; on release it springs to the previous or
 * next month, and only then reports it. Tapping the month opens a sheet with
 * the year's months. `min` / `max` ("YYYY-MM") limit the choice.
 */
export function MonthStepper({
  month,
  onChange,
  min,
  max,
  marks = 'movements',
}: {
  /** "YYYY-MM" */
  month: string
  onChange: (month: string) => void
  min?: string
  max?: string
  /** What the dots under the sheet's months count. */
  marks?: MonthMarks
}) {
  const bounds: MonthBounds = { min, max }
  const single = isSingleMonth(bounds)
  const prev = stepMonth(month, -1, bounds)
  const next = stepMonth(month, 1, bounds)
  const title = monthTitle(month)
  const [picking, setPicking] = useState(false)

  // The strip shows the months in [lo, hi]: two on each side of the current
  // one, and every month between it and the last one while it slides there.
  const target = monthIndex(month)
  const [shown, setShown] = useState(target)
  const [span, setSpan] = useState({ lo: target - 2, hi: target + 2 })
  if (target !== shown) {
    setShown(target)
    setSpan({ lo: Math.min(shown, target) - 2, hi: Math.max(shown, target) + 2 })
  }

  const windowRef = useRef<HTMLElement | null>(null)
  const stripRef = useRef<HTMLDivElement>(null)
  /** Where the strip is, in months (fractional while dragging or sliding). */
  const pos = useRef(target)
  const drag = useRef<Drag | null>(null)
  // A drag ends with a click on the window: it must not open the sheet.
  const skipClick = useRef(false)
  const settleTimer = useRef(0)

  /** Width of each month name in the strip, measured when the strip changes. */
  const widths = useRef<number[]>([])

  function measure() {
    const strip = stripRef.current
    if (!strip) return
    widths.current = Array.from(strip.children as HTMLCollectionOf<HTMLElement>, (el) => el.offsetWidth || NAME)
  }

  /** Puts the strip at `p` (in months): that month centered, the rest beside it. */
  function place(p: number, animate: boolean, lo = span.lo) {
    pos.current = p
    const strip = stripRef.current
    if (!strip) return
    const width = windowRef.current?.clientWidth || WINDOW
    const centers = centersOf(widths.current)
    const x = centerAt(centers, p - lo)
    const reveal = Math.min(1, Math.abs(p - Math.round(p)) * 3)
    const transition = animate ? `transform ${SETTLE}, opacity ${SETTLE}` : 'none'
    Array.from(strip.children as HTMLCollectionOf<HTMLElement>).forEach((el, i) => {
      const d = lo + i - p
      const pose = slotPose(d)
      // At rest only the current month shows; the neighbors fade in as the
      // strip leaves a month, so no cut-off pieces peek out of the window.
      const opacity = Math.abs(d) < 0.001 ? 1 : pose.opacity * reveal
      const left = width / 2 + (centers[i] ?? 0) - x - (widths.current[i] ?? NAME) / 2
      el.style.transition = transition
      el.style.transform = `translate3d(${left}px, 0, 0) scale(${pose.scale})`
      el.style.opacity = String(opacity)
    })
  }

  /** px from the current month to the previous (-1) or next (+1) one. */
  function spacing(dir: -1 | 1): number {
    const centers = centersOf(widths.current)
    const i = target - span.lo
    const d = Math.abs((centers[i + dir] ?? 0) - (centers[i] ?? 0))
    return d || NAME + GAP
  }

  // The month changed (drag, arrows, sheet): slide from where the strip is.
  useLayoutEffect(() => {
    const from = pos.current
    measure()
    place(from, false)
    if (from === target || reducedMotion()) {
      place(target, false)
      return
    }
    void stripRef.current?.offsetWidth // start the transition from `from`
    place(target, true)
    window.clearTimeout(settleTimer.current)
    settleTimer.current = window.setTimeout(() => {
      setSpan({ lo: target - 2, hi: target + 2 })
    }, SETTLE_MS + 40)
    // place() only reads refs and the span, which the next effect covers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target])

  // New months in the strip: measure them and keep the strip where it is.
  useLayoutEffect(() => {
    measure()
    if (pos.current === target) place(target, false, span.lo)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [span.lo, span.hi])

  useEffect(() => () => window.clearTimeout(settleTimer.current), [])

  function onPointerDown(e: PointerEvent<HTMLElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    drag.current = {
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      t: e.timeStamp,
      dx: 0,
      speed: 0,
      active: false,
    }
  }

  function onPointerMove(e: PointerEvent<HTMLElement>) {
    const d = drag.current
    if (!d || d.pointerId !== e.pointerId) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.active) {
      // A vertical gesture is the page's scroll: let it go.
      if (Math.abs(dy) > DRAG_SLOP && Math.abs(dy) > Math.abs(dx)) {
        drag.current = null
        return
      }
      if (Math.abs(dx) < DRAG_SLOP) return
      d.active = true
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId)
      } catch {
        // The pointer is already gone.
      }
    }
    const dt = Math.max(1, e.timeStamp - d.t)
    d.speed = (dx - d.dx) / dt
    d.dx = dx
    d.t = e.timeStamp
    window.clearTimeout(settleTimer.current)
    place(dragPosition(month, dx, spacing(dx > 0 ? -1 : 1), bounds), false)
  }

  function onPointerUp(e: PointerEvent<HTMLElement>) {
    const d = drag.current
    drag.current = null
    if (!d?.active || d.pointerId !== e.pointerId) return
    skipClick.current = true
    // A pause before letting go is not a flick.
    const speed = e.timeStamp - d.t > 80 ? 0 : d.speed
    const settled = releaseMonth(month, d.dx, speed, bounds)
    if (settled !== month) onChange(settled)
    else place(target, !reducedMotion())
  }

  function onPointerCancel() {
    if (!drag.current?.active) {
      drag.current = null
      return
    }
    drag.current = null
    place(target, !reducedMotion())
  }

  function onKeyDown(e: KeyboardEvent<HTMLElement>) {
    const to = e.key === 'ArrowLeft' ? prev : e.key === 'ArrowRight' ? next : undefined
    if (to === undefined) return
    e.preventDefault()
    if (to) onChange(to)
  }

  const months: number[] = []
  for (let i = span.lo; i <= span.hi; i++) months.push(i)
  const strip = (
    <div ref={stripRef} className="month-stepper__strip" aria-hidden="true">
      {months.map((i) => (
        <span
          key={i}
          className="month-stepper__month"
        >
          {monthTitle(monthFromIndex(i))}
        </span>
      ))}
    </div>
  )
  const handlers = {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
  }

  return (
    <div className="month-stepper">
      <button
        type="button"
        className="month-stepper__arrow"
        aria-label="Mes anterior"
        disabled={!prev}
        onClick={() => prev && onChange(prev)}
      >
        <Icon name="chevronLeft" size={22} strokeWidth={2.2} />
      </button>
      {single ? (
        <div
          ref={(el) => {
            windowRef.current = el
          }}
          className="month-stepper__window"
          role="group"
          aria-label={title}
          {...handlers}
        >
          {strip}
        </div>
      ) : (
        <button
          ref={(el) => {
            windowRef.current = el
          }}
          type="button"
          className="month-stepper__window"
          aria-label={`${title}, cambiar mes`}
          aria-haspopup="dialog"
          onClick={() => {
            if (skipClick.current) {
              skipClick.current = false
              return
            }
            setPicking(true)
          }}
          onKeyDown={onKeyDown}
          {...handlers}
        >
          {strip}
        </button>
      )}
      <button
        type="button"
        className="month-stepper__arrow"
        aria-label="Mes siguiente"
        disabled={!next}
        onClick={() => next && onChange(next)}
      >
        <Icon name="chevronRight" size={22} strokeWidth={2.2} />
      </button>

      {!single && (
        <MonthSheet
          open={picking}
          onClose={() => setPicking(false)}
          month={month}
          bounds={bounds}
          marks={marks}
          onChange={(m) => {
            setPicking(false)
            if (m !== month) onChange(m)
          }}
        />
      )}
    </div>
  )
}

/** "Elige un mes": ‹ year › over a 3 × 4 grid of the year's months. */
function MonthSheet({
  open,
  onClose,
  month,
  bounds,
  marks,
  onChange,
}: {
  open: boolean
  onClose: () => void
  month: string
  bounds: MonthBounds
  marks: MonthMarks
  onChange: (month: string) => void
}) {
  const monthYear = Number(month.slice(0, 4))
  const [year, setYear] = useState(monthYear)
  // Each time it opens, it starts on the year of the current month.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setYear(monthYear)
  }
  const marked = useMonthsWithData(year, marks, open).data
  const cells = yearCells(year, month, bounds, marked)

  return (
    <Sheet open={open} title="Elige un mes" onClose={onClose} className="sheet--months">
      <div className="month-sheet__year">
        <button
          type="button"
          className="month-stepper__arrow"
          aria-label="Año anterior"
          disabled={!canShowYear(year, -1, bounds)}
          onClick={() => setYear((y) => y - 1)}
        >
          <Icon name="chevronLeft" size={22} strokeWidth={2.2} />
        </button>
        <span className="month-sheet__year-label" aria-live="polite">
          {year}
        </span>
        <button
          type="button"
          className="month-stepper__arrow"
          aria-label="Año siguiente"
          disabled={!canShowYear(year, 1, bounds)}
          onClick={() => setYear((y) => y + 1)}
        >
          <Icon name="chevronRight" size={22} strokeWidth={2.2} />
        </button>
      </div>
      <div className="month-sheet__grid">
        {cells.map((cell) => (
          <button
            key={cell.month}
            type="button"
            className={`month-sheet__cell${cell.selected ? ' month-sheet__cell--selected' : ''}`}
            aria-label={cell.marked ? `${cell.name}, con movimientos` : cell.name}
            aria-current={cell.selected ? 'date' : undefined}
            disabled={cell.disabled}
            onClick={() => onChange(cell.month)}
          >
            {cell.label}
            <span
              className={`month-sheet__dot${cell.marked ? ' month-sheet__dot--on' : ''}`}
              aria-hidden="true"
            />
          </button>
        ))}
      </div>
    </Sheet>
  )
}
