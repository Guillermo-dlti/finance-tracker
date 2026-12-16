/** Pulled this far (px, after the resistance), letting go reloads. */
export const PULL_TRIGGER = 70
/** Where the content rests while it reloads. */
export const PULL_HOLD = 56
/** The most the content can be pulled down. */
const PULL_MAX = 120

/** Rubber band: follows the finger at first, then stiffens. */
export function resist(dy: number): number {
  if (dy <= 0) return 0
  // About 0.75× the finger at first; reloading takes a ~140 px pull.
  return PULL_MAX * (1 - Math.exp(-dy / 160))
}

/** Fastest scroll (px/ms) still landing on the bottom without a bounce. */
export const BOUNCE_MIN_SPEED = 0.6
/** The most a fast scroll overshoots the bottom before springing back. */
const BOUNCE_MAX = 40

/**
 * How far past the bottom a scroll arriving at `speed` px/ms overshoots,
 * on the same rubber band as a drag (0 when it arrives slowly).
 */
export function bounceDistance(speed: number): number {
  if (speed < BOUNCE_MIN_SPEED) return 0
  return Math.min(BOUNCE_MAX, resist(speed * 30))
}
