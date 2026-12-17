/**
 * Geometry of the Home card carousel (docs/diseno.md, "Carrusel de tarjetas").
 * Pure functions: the component writes their results straight to the DOM.
 */

/** Horizontal distance between two neighboring cards, and drag px per card. */
export const CARD_STEP = 250
/** How far back (px) a card one step away sits. */
const CARD_DEPTH = 140
/** Turn (deg) of a card one step away. */
const CARD_TURN = 24
/** A card is fully opaque up to this offset and gone at FADE_END. */
const FADE_START = 1
const FADE_END = 1.7
/** A release past this distance (px) or speed (px/ms) changes card. */
export const SWITCH_DISTANCE = 60
export const SWITCH_VELOCITY = 0.5
/** A press that moves less than this (px) is a tap. */
export const TAP_SLOP = 6
/** Past the first or last card the drag moves this much per px. */
const EDGE_RESISTANCE = 0.35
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

/** Offset of card `index` from the front, in cards, while dragged `dragPx`. */
export function cardOffset(index: number, activeIndex: number, dragPx: number): number {
  return index - activeIndex + dragPx / CARD_STEP
}

/** Where a card at offset `o` sits. Reduced motion: a flat slide, no turn or depth. */
export function cardPose(o: number, reduced = false): CardPose {
  const distance = Math.abs(o)
  const x = round(o * CARD_STEP)
  const transform = reduced
    ? `translate3d(${x}px, 0px, 0px)`
    : `translate3d(${x}px, 0px, ${round(-distance * CARD_DEPTH)}px) rotateY(${round(-o * CARD_TURN)}deg)`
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

/** Drag distance shown for a finger moved `dx`: elastic past the ends. */
export function dragOffset(dx: number, index: number, count: number): number {
  const pastStart = index <= 0 && dx > 0
  const pastEnd = index >= count - 1 && dx < 0
  return pastStart || pastEnd ? dx * EDGE_RESISTANCE : dx
}

/** Card in front after letting go: next or previous when pulled far or fast enough. */
export function releaseIndex(index: number, dx: number, velocity: number, count: number): number {
  let step = 0
  if (dx <= -SWITCH_DISTANCE || (velocity <= -SWITCH_VELOCITY && dx < -TAP_SLOP)) step = 1
  else if (dx >= SWITCH_DISTANCE || (velocity >= SWITCH_VELOCITY && dx > TAP_SLOP)) step = -1
  return Math.max(0, Math.min(count - 1, index + step))
}
