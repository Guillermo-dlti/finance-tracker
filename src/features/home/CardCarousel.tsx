import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cardOffset, cardPose } from './cardGeometry'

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
  const slotRefs = useRef<(HTMLButtonElement | null)[]>([])

  // Puts every card where it belongs for the active one.
  useLayoutEffect(() => {
    const reduced = reducedMotion()
    slotRefs.current.forEach((slot, index) => {
      if (!slot) return
      const pose = cardPose(cardOffset(index, activeIndex, 0), reduced)
      slot.style.transform = pose.transform
      slot.style.opacity = String(pose.opacity)
      slot.style.zIndex = String(pose.zIndex)
      slot.style.pointerEvents = pose.opacity === 0 ? 'none' : ''
      const shine = slot.querySelector<HTMLElement>('.account-card__shine')
      if (shine) shine.style.transform = `translate3d(${pose.shineX}px, 0, 0)`
    })
  }, [activeIndex, cards.length])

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
    <div className="card-carousel" onKeyDown={onKeyDown}>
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
