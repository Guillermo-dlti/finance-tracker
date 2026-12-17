import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { TAP_SLOP, cardOffset, cardPose, dragOffset, releaseIndex } from './cardGeometry'

export interface CarouselCard {
  key: string
  /** Name for the pagination dot, e.g. the account name. */
  name: string
  /** Whole card for screen readers, with what a tap does. */
  ariaLabel: string
  face: ReactNode
}

const reducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** Movement (px) that decides whether a press is a sideways drag or a scroll. */
const AXIS_SLOP = 8
/** A pause longer than this (ms) before letting go means no flick. */
const FLICK_WINDOW = 100

interface Drag {
  pointerId: number
  x0: number
  y0: number
  axis: 'x' | 'y' | null
  dx: number
  lastX: number
  lastT: number
  /** px/ms, smoothed. */
  velocity: number
}

/**
 * Cards in 3D perspective, the active one in front (docs/diseno.md,
 * "Carrusel de tarjetas"). Poses are written to the DOM, not rendered, so
 * moving cards never re-renders the screen.
 */
export function CardCarousel({
  cards,
  activeIndex,
  onActiveChange,
  onOpen,
}: {
  cards: CarouselCard[]
  activeIndex: number
  onActiveChange: (index: number) => void
  /** The front card was tapped. */
  onOpen: (index: number) => void
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const slotRefs = useRef<(HTMLButtonElement | null)[]>([])
  const drag = useRef<Drag | null>(null)
  const frame = useRef(0)
  /** The press moved: its click is not a tap. */
  const moved = useRef(false)
  const count = cards.length

  /** Writes every card's pose for `front` in front, dragged `dragPx`. */
  const paint = useCallback((front: number, dragPx: number) => {
    const reduced = reducedMotion()
    slotRefs.current.forEach((slot, index) => {
      if (!slot) return
      const pose = cardPose(cardOffset(index, front, dragPx), reduced)
      slot.style.transform = pose.transform
      slot.style.opacity = String(pose.opacity)
      slot.style.zIndex = String(pose.zIndex)
      slot.style.pointerEvents = pose.opacity === 0 ? 'none' : ''
      // The front card flies to the account detail (lib/viewTransition.ts).
      slot.style.viewTransitionName = index === front && dragPx === 0 ? 'account-card' : ''
      const shine = slot.querySelector<HTMLElement>('.account-card__shine')
      if (shine) shine.style.transform = `translate3d(${pose.shineX}px, 0px, 0px)`
    })
  }, [])

  // Puts every card where it belongs for the active one.
  useLayoutEffect(() => {
    slotRefs.current.length = count
    paint(activeIndex, 0)
  }, [activeIndex, count, paint])

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const endDrag = (letGo: boolean) => {
    const d = drag.current
    drag.current = null
    cancelAnimationFrame(frame.current)
    if (!d || d.axis !== 'x') return
    rootRef.current?.removeAttribute('data-dragging')
    const flick = performance.now() - d.lastT < FLICK_WINDOW ? d.velocity : 0
    const next = letGo ? releaseIndex(activeIndex, d.dx, flick, count) : activeIndex
    // Painted now, with transitions back on, so it settles from where the finger left it.
    paint(next, 0)
    if (next !== activeIndex) onActiveChange(next)
  }

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    moved.current = false
    const now = performance.now()
    drag.current = {
      pointerId: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      axis: null,
      dx: 0,
      lastX: e.clientX,
      lastT: now,
      velocity: 0,
    }
  }

  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current
    if (!d || e.pointerId !== d.pointerId) return
    const dx = e.clientX - d.x0
    const dy = e.clientY - d.y0
    if (Math.abs(dx) > TAP_SLOP || Math.abs(dy) > TAP_SLOP) moved.current = true
    if (d.axis === null) {
      if (Math.abs(dx) > AXIS_SLOP && Math.abs(dx) > Math.abs(dy)) {
        d.axis = 'x'
        // Only now: a tap must still reach the card under the finger.
        rootRef.current?.setPointerCapture?.(e.pointerId)
        rootRef.current?.setAttribute('data-dragging', '')
      } else if (Math.abs(dy) > AXIS_SLOP) {
        // The page scrolls; the cards stay put.
        drag.current = null
        return
      } else return
    }
    const now = performance.now()
    if (now > d.lastT) {
      const instant = (e.clientX - d.lastX) / (now - d.lastT)
      d.velocity = d.velocity * 0.6 + instant * 0.4
    }
    d.lastX = e.clientX
    d.lastT = now
    d.dx = dx
    if (!frame.current) {
      frame.current = requestAnimationFrame(() => {
        frame.current = 0
        const current = drag.current
        if (current) paint(activeIndex, dragOffset(current.dx, activeIndex, count))
      })
    }
  }

  const select = (index: number) => {
    const next = Math.max(0, Math.min(cards.length - 1, index))
    if (next !== activeIndex) onActiveChange(next)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') select(activeIndex - 1)
    else if (e.key === 'ArrowRight') select(activeIndex + 1)
    else return
    e.preventDefault()
  }

  return (
    <div
      ref={rootRef}
      className="card-carousel"
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => endDrag(true)}
      onPointerCancel={() => endDrag(false)}
      onLostPointerCapture={() => endDrag(true)}
      onClickCapture={(e) => {
        // A drag that ends over a card is not a tap on it.
        if (!moved.current) return
        moved.current = false
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <div className="card-carousel__stage">
        {cards.map((card, index) => {
          const active = index === activeIndex
          return (
            <button
              key={card.key}
              ref={(el) => {
                slotRefs.current[index] = el
              }}
              type="button"
              className="card-carousel__slot"
              aria-label={card.ariaLabel}
              aria-hidden={active ? undefined : true}
              tabIndex={active ? 0 : -1}
              onClick={() => (active ? onOpen(index) : select(index))}
            >
              {card.face}
            </button>
          )
        })}
      </div>

      {cards.length > 1 && (
        <div className="card-carousel__dots" role="tablist" aria-label="Cuentas">
          {cards.map((card, index) => (
            <button
              key={card.key}
              type="button"
              role="tab"
              className="card-carousel__dot"
              aria-selected={index === activeIndex}
              aria-label={card.name}
              tabIndex={index === activeIndex ? 0 : -1}
              onClick={() => select(index)}
            />
          ))}
        </div>
      )}
    </div>
  )
}
