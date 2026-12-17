/**
 * Route changes animated with the View Transitions API (Safari 18+): the
 * account card flies between Home and its detail (docs/diseno.md).
 *
 * BrowserRouter commits a navigation later, inside a React transition, so
 * the snapshot of the new screen waits until `routeCommitted()` is called
 * from a layout effect of the new location (TabLayout).
 */

export type TransitionDirection = 'open' | 'close'

/** Longest wait (ms) for the new screen before the snapshot is taken anyway. */
const COMMIT_TIMEOUT = 600

let committed: (() => void) | null = null
/** Where Home was scrolled when a card was opened; restored on the way back. */
let savedScroll: number | null = null

const reducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** Tells a pending transition that the new route is on screen. */
export function routeCommitted() {
  committed?.()
}

function placeScroll(direction: TransitionDirection) {
  if (direction === 'open') {
    savedScroll = window.scrollY
    window.scrollTo(0, 0)
  } else {
    window.scrollTo(0, savedScroll ?? 0)
    savedScroll = null
  }
}

/**
 * Runs `go` (a navigate call) as a view transition: "open" sends the screen
 * back and brings the new one up from below, "close" the reverse. Without
 * support, or with reduced motion, it just navigates.
 */
export function navigateWithTransition(go: () => void, direction: TransitionDirection) {
  const root = document.documentElement
  if (typeof document.startViewTransition !== 'function' || reducedMotion()) {
    // Scrolls once the new screen is in.
    committed = () => {
      committed = null
      placeScroll(direction)
    }
    go()
    return
  }
  root.dataset.transition = direction
  const transition = document.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        const done = () => {
          clearTimeout(timer)
          committed = null
          placeScroll(direction)
          resolve()
        }
        const timer = setTimeout(done, COMMIT_TIMEOUT)
        committed = done
        go()
      }),
  )
  transition.finished.finally(() => {
    delete root.dataset.transition
  })
}
