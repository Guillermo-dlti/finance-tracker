/**
 * Geometry of the Home card carousel (docs/diseno.md, "Carrusel de tarjetas").
 * Pure functions: the component writes their results straight to the DOM.
 */

/** Width of a card's scroll slot: the distance between two neighboring cards. */
export const CARD_STEP = 250
/** Distance (px) from the eye to the screen, as `perspective` would give. */
const PERSPECTIVE = 1100
/** How far back (px) a card one step away sits. */
const CARD_DEPTH = 140
/** Turn (deg) of a card one step away. */
const CARD_TURN = 24
/** A card is fully opaque up to this offset and gone at FADE_END. */
const FADE_START = 1
const FADE_END = 1.7
/** The shine moves this many px per card of offset, up to SHINE_MAX. */
const SHINE_STEP = 60
const SHINE_MAX = 90

export interface CardPose {
  transform: string
  opacity: number
  zIndex: number
  /** Horizontal shift (px) of the light reflected on the card. */
  shineX: number
}

const round = (n: number, digits = 2) => {
  const k = 10 ** digits
  return Math.round(n * k) / k || 0
}

/** Offset of card `index` from the front, in cards, with the strip scrolled `scrollLeft`. */
export function cardOffset(index: number, scrollLeft: number): number {
  return index - scrollLeft / CARD_STEP
}

/** Card whose slot is closest to the center. */
export function nearestIndex(scrollLeft: number, count: number): number {
  return Math.max(0, Math.min(count - 1, Math.round(scrollLeft / CARD_STEP)))
}

/** Scroll position that puts card `index` in front. */
export function scrollLeftFor(index: number): number {
  return index * CARD_STEP
}

/**
 * Where a card at offset `o` sits. The scroll already places it o·250 px from
 * the center, so the pose only turns it and pushes it back. Each card carries
 * its own `perspective()`, shifted to the strip's center, which looks exactly
 * like one shared `perspective` there. Reduced motion: flat, no turn or depth.
 */
export function cardPose(o: number, reduced = false): CardPose {
  const distance = Math.abs(o)
  const x = round(o * CARD_STEP)
  const transform = reduced
    ? 'none'
    : `translateX(${round(-x)}px) perspective(${PERSPECTIVE}px) ` +
      `translate3d(${x}px, 0px, ${round(-distance * CARD_DEPTH)}px) rotateY(${round(-o * CARD_TURN)}deg)`
  let opacity = 1
  if (distance >= FADE_END) opacity = 0
  else if (distance > FADE_START) opacity = round(1 - (distance - FADE_START) / (FADE_END - FADE_START), 3)
  return {
    transform,
    opacity,
    zIndex: 100 - Math.round(distance * 10),
    shineX: round(Math.max(-SHINE_MAX, Math.min(SHINE_MAX, -o * SHINE_STEP))),
  }
}

/**
 * Pagination dot under a finger at `x`, for dots spread from `left` over
 * `width` px (each takes an equal share). Beyond either end it is the first
 * or last dot, so the finger can drift off the capsule while scrubbing.
 */
export function dotIndexAt(x: number, left: number, width: number, count: number): number {
  if (count <= 1 || width <= 0) return 0
  return Math.max(0, Math.min(count - 1, Math.floor(((x - left) / width) * count)))
}
