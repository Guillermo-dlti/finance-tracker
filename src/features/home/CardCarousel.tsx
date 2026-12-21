import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { cardOffset, cardPose, dotIndexAt, nearestIndex, scrollLeftFor } from './cardGeometry'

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

/** Without `scrollend`, the scroll counts as over after this long (ms) without moving. */
const SETTLE_MS = 100
/** A finger resting on the dots this long (ms) starts scrubbing. */
const HOLD_MS = 250
/** Sideways travel (px) on the dots that starts scrubbing at once. */
const DRAG_PX = 8

/** Scrolls the strip to `left`, gliding unless motion is reduced or `instant`. */
function scrollStrip(strip: HTMLElement, left: number, instant: boolean) {
  const behavior = instant || reducedMotion() ? 'auto' : 'smooth'
  if (typeof strip.scrollTo === 'function') strip.scrollTo({ left, behavior })
  else strip.scrollLeft = left
}

/**
 * Cards in 3D perspective, the active one in front (docs/diseno.md,
 * "Carrusel de tarjetas"). A native horizontal scroll with snap points moves
 * them, so a swipe feels like any iOS carousel; each scroll frame writes the
 * cards' turn and depth to the DOM, without re-rendering. The active card
 * (dots, Recientes, the remembered one) changes when the scroll is over.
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
  const stripRef = useRef<HTMLDivElement>(null)
  /** Each card's snap slot; the slot stays put and its card takes the pose. */
  const slotRefs = useRef<(HTMLDivElement | null)[]>([])
  const count = cards.length
  const mounted = useRef(false)
  const dotsRef = useRef<HTMLDivElement>(null)
  /** Dot under the finger while scrubbing, else null. */
  const [scrubIndex, setScrubIndex] = useState<number | null>(null)
  const scrubbing = useRef(false)
  const scrubAt = useRef<number | null>(null)
  const press = useRef<{ id: number; x: number; timer: number } | null>(null)
  const swallowClick = useRef(false)
  // Read by the scroll listeners, which outlive a render.
  const latest = useRef({ activeIndex, count, onActiveChange })
  useLayoutEffect(() => {
    latest.current = { activeIndex, count, onActiveChange }
  })

  /** Writes every card's pose for where the strip is scrolled now. */
  const paint = useCallback(() => {
    const strip = stripRef.current
    if (!strip) return
    const reduced = reducedMotion()
    const scrollLeft = strip.scrollLeft
    slotRefs.current.forEach((slot, index) => {
      const card = slot?.firstElementChild as HTMLElement | null | undefined
      if (!slot || !card) return
      const o = cardOffset(index, scrollLeft)
      const pose = cardPose(o, reduced)
      // Only the card turns: browsers snap to the transformed box, so a
      // turned slot would snap off center.
      card.style.transform = pose.transform
      slot.style.opacity = String(pose.opacity)
      slot.style.zIndex = String(pose.zIndex)
      slot.style.pointerEvents = pose.opacity === 0 ? 'none' : ''
      // The front card flies to the account detail (lib/viewTransition.ts).
      card.style.viewTransitionName = Math.abs(o) < 0.01 ? 'account-card' : ''
      const shine = card.querySelector<HTMLElement>('.account-card__shine')
      if (shine) shine.style.transform = `translate3d(${pose.shineX}px, 0px, 0px)`
    })
  }, [])

  // Puts the active card in front: right away on the first render (or when
  // the cards change), gliding when it changed from a dot, a key or a tap.
  // A change that came from scrolling finds the strip already there.
  useLayoutEffect(() => {
    slotRefs.current.length = count
    const strip = stripRef.current
    if (strip && nearestIndex(strip.scrollLeft, count) !== activeIndex) {
      scrollStrip(strip, scrollLeftFor(activeIndex), !mounted.current)
    }
    mounted.current = true
    paint()
  }, [activeIndex, count, paint])

  useEffect(() => {
    const strip = stripRef.current
    if (!strip) return
    let frame = 0
    let timer = 0
    let touching = false

    /** The scroll is over: the card in the middle becomes the active one. */
    const settle = () => {
      clearTimeout(timer)
      // A finger holding the strip still has not decided yet.
      if (touching || scrubbing.current) return
      const { activeIndex: active, count: total, onActiveChange: change } = latest.current
      const index = nearestIndex(strip.scrollLeft, total)
      if (index !== active) change(index)
    }
    const onScroll = () => {
      if (!frame) {
        frame = requestAnimationFrame(() => {
          frame = 0
          paint()
        })
      }
      clearTimeout(timer)
      timer = window.setTimeout(settle, SETTLE_MS)
    }
    const onTouchStart = () => {
      touching = true
      clearTimeout(timer)
    }
    const onTouchEnd = () => {
      touching = false
      // If the finger lets go without moving the strip again, no scroll will end it.
      clearTimeout(timer)
      timer = window.setTimeout(settle, SETTLE_MS)
    }

    strip.addEventListener('scroll', onScroll, { passive: true })
    strip.addEventListener('scrollend', settle)
    strip.addEventListener('touchstart', onTouchStart, { passive: true })
    strip.addEventListener('touchend', onTouchEnd, { passive: true })
    strip.addEventListener('touchcancel', onTouchEnd, { passive: true })
    return () => {
      strip.removeEventListener('scroll', onScroll)
      strip.removeEventListener('scrollend', settle)
      strip.removeEventListener('touchstart', onTouchStart)
      strip.removeEventListener('touchend', onTouchEnd)
      strip.removeEventListener('touchcancel', onTouchEnd)
      cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
  }, [paint])

  /** Brings card `index` to the front (dots, keys, a tap on a card behind). */
  const select = (index: number) => {
    const next = Math.max(0, Math.min(count - 1, index))
    const strip = stripRef.current
    if (strip) scrollStrip(strip, scrollLeftFor(next), false)
    if (next !== activeIndex) onActiveChange(next)
  }

  /** Dot under clientX, measured from the first dot's left to the last one's right. */
  const dotAt = (clientX: number) => {
    const dots = dotsRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')
    if (!dots || dots.length === 0) return 0
    const left = dots[0].getBoundingClientRect().left
    const right = dots[dots.length - 1].getBoundingClientRect().right
    return dotIndexAt(clientX, left, right - left, count)
  }

  const scrubTo = (clientX: number) => {
    const index = dotAt(clientX)
    if (scrubAt.current === index) return
    scrubAt.current = index
    setScrubIndex(index)
    const strip = stripRef.current
    if (strip) scrollStrip(strip, scrollLeftFor(index), false)
  }

  const startScrub = (e: PointerEvent) => {
    if (scrubbing.current) return
    scrubbing.current = true
    scrubAt.current = null
    swallowClick.current = true
    try {
      dotsRef.current?.setPointerCapture(e.pointerId)
    } catch {
      // The pointer is already gone; the end handler cleans up.
    }
    scrubTo(e.clientX)
  }

  const endPress = (e: PointerEvent) => {
    const p = press.current
    if (!p || p.id !== e.pointerId) return
    clearTimeout(p.timer)
    press.current = null
    if (!scrubbing.current) return
    scrubbing.current = false
    const final = dotAt(e.clientX)
    setScrubIndex(null)
    const strip = stripRef.current
    if (strip) scrollStrip(strip, scrollLeftFor(final), false)
    if (e.type !== 'pointercancel' && final !== activeIndex) onActiveChange(final)
    // The click that follows a scrub is not a tap on a dot.
    window.setTimeout(() => {
      swallowClick.current = false
    }, 0)
  }

  const onDotsDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const timer = window.setTimeout(() => startScrub(e), HOLD_MS)
    press.current = { id: e.pointerId, x: e.clientX, timer }
  }

  const onDotsMove = (e: PointerEvent) => {
    const p = press.current
    if (!p || p.id !== e.pointerId) return
    if (scrubbing.current) scrubTo(e.clientX)
    else if (Math.abs(e.clientX - p.x) > DRAG_PX) startScrub(e)
  }

  useEffect(
    () => () => {
      clearTimeout(press.current?.timer)
    },
    [],
  )

  const onTap = (index: number) => {
    const strip = stripRef.current
    // Only a card at rest in front opens; one still moving is brought there.
    const atRest = !strip || Math.abs(strip.scrollLeft - scrollLeftFor(index)) < 1
    if (index === activeIndex && atRest) onOpen(index)
    else select(index)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') select(activeIndex - 1)
    else if (e.key === 'ArrowRight') select(activeIndex + 1)
    else return
    e.preventDefault()
  }

  return (
    <div className="card-carousel" onKeyDown={onKeyDown}>
      <div ref={stripRef} className="card-carousel__stage">
        {cards.map((card, index) => {
          const active = index === activeIndex
          return (
            <div
              key={card.key}
              ref={(el) => {
                slotRefs.current[index] = el
              }}
              className="card-carousel__slot"
            >
              {/* A div, not a button: the face may hold its own buttons (the
                  balance's eye), which stop their click from reaching it. The
                  button under the face names the card and takes the keyboard. */}
              <div
                className="card-carousel__card"
                data-active={active || undefined}
                aria-hidden={active ? undefined : true}
                onClick={() => onTap(index)}
              >
                <button
                  type="button"
                  className="card-carousel__open"
                  aria-label={card.ariaLabel}
                  tabIndex={active ? 0 : -1}
                />
                {card.face}
              </div>
            </div>
          )
        })}
      </div>

      {cards.length > 1 && (
        <div
          ref={dotsRef}
          className="card-carousel__dots"
          data-scrubbing={scrubIndex !== null || undefined}
          role="tablist"
          aria-label="Cuentas"
          onPointerDown={onDotsDown}
          onPointerMove={onDotsMove}
          onPointerUp={endPress}
          onPointerCancel={endPress}
          onLostPointerCapture={endPress}
        >
          {cards.map((card, index) => (
            <button
              key={card.key}
              type="button"
              role="tab"
              className="card-carousel__dot"
              aria-selected={index === (scrubIndex ?? activeIndex)}
              aria-label={card.name}
              tabIndex={index === activeIndex ? 0 : -1}
              onClick={() => {
                if (!swallowClick.current) select(index)
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}
