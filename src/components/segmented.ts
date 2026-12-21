/** Where an option sits inside the control, in px from its left edge. */
export interface Segment {
  left: number
  width: number
}

/**
 * The option under the finger: the one whose box holds `x`, else the nearest
 * one (the finger may leave the control while scrubbing). -1 with no options.
 */
export function indexAt(x: number, segments: readonly Segment[]): number {
  let best = -1
  let bestDistance = Infinity
  segments.forEach((s, i) => {
    if (x >= s.left && x < s.left + s.width) {
      best = i
      bestDistance = -1
    }
    if (bestDistance < 0) return
    const distance = Math.abs(x - (s.left + s.width / 2))
    if (distance < bestDistance) {
      best = i
      bestDistance = distance
    }
  })
  return best
}

/**
 * Left edge of the lens while it follows the finger: centered on `x`, as wide
 * as the option under it, never past the first or last option.
 */
export function lensLeft(x: number, width: number, segments: readonly Segment[]): number {
  if (segments.length === 0) return 0
  const min = segments[0].left
  const last = segments[segments.length - 1]
  const max = last.left + last.width - width
  return Math.min(Math.max(x - width / 2, min), Math.max(min, max))
}

/**
 * The option an arrow key (or Home / End) moves to from `index`, wrapping
 * around like native radio buttons; null for other keys. From no choice (-1),
 * forward keys go to the first option and backward ones to the last.
 */
export function nextIndex(index: number, key: string, count: number): number | null {
  if (count === 0) return null
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[key]
  if (!step) return null
  if (index < 0) return step > 0 ? 0 : count - 1
  return (index + step + count) % count
}
