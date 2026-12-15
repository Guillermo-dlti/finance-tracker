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
