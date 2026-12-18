import { useCallback, useEffect, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cardOffset, cardPose, nearestIndex, scrollLeftFor } from './cardGeometry'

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
      if (touching) return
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
              <button
                type="button"
                className="card-carousel__card"
                aria-label={card.ariaLabel}
                aria-hidden={active ? undefined : true}
                tabIndex={active ? 0 : -1}
                onClick={() => onTap(index)}
              >
                {card.face}
              </button>
            </div>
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
