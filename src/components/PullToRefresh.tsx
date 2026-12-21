import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from './Icon'
import { PULL_HOLD, PULL_TRIGGER, bounceDistance, resist } from './pullResistance'

/** The spinner shows at least this long, so a fast reload still reads as one. */
const MIN_SPIN_MS = 600
/** A fast scroll reaches its overshoot in this long, then springs back. */
const BOUNCE_OUT_MS = 120
/** Touches here are not the page's: sheets, the floating bars, the undo toast. */
const NOT_THE_PAGE = '.sheet, .sheet-backdrop, .tabbar, .fab, .selection-bar, .toast-region'

const scrollMax = () => document.documentElement.scrollHeight - window.innerHeight
const atTop = () => window.scrollY <= 0
/** A page that fits the screen has nothing to scroll: its bottom is also its top. */
const isShort = () => scrollMax() <= 0
const atBottom = () => isShort() || window.scrollY >= scrollMax() - 1
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/**
 * Elastic edges for every screen, like iOS (base.css turns the native
 * bounce off). Pulling down at the top stretches the content, which follows
 * the finger and springs back; when `refreshable` it also reloads every
 * query on screen: an arrow turns with the pull, then spins while reloading.
 * Pushing up at the bottom stretches the same way and springs back without
 * reloading; a fast scroll that hits the bottom bounces a little.
 *
 * On a page that scrolls, the bottom grows a spacer and scrolls into it
 * instead of moving the content: the compact title bar is `position: fixed`
 * inside the content, and a transform there would carry it off screen. A
 * short page (it fits the screen) has no scroll to take there, and scrolling
 * would show the compact bar, so its content moves up instead (the bar is
 * hidden then, so nothing is carried off).
 */
export function PullToRefresh({
  refreshable,
  children,
}: {
  refreshable: boolean
  children: ReactNode
}) {
  const queryClient = useQueryClient()
  const contentRef = useRef<HTMLDivElement>(null)
  const indicatorRef = useRef<HTMLDivElement>(null)
  const tailRef = useRef<HTMLDivElement>(null)
  const [refreshing, setRefreshing] = useState(false)
  const refreshingRef = useRef(false)

  useEffect(() => {
    const content = contentRef.current
    const indicator = indicatorRef.current
    const tail = tailRef.current
    if (!content || !indicator || !tail) return
    let start: { x: number; y: number } | null = null
    let locked = false
    let lastY = 0
    let mode: 'top' | 'bottom' | null = null
    let anchor = 0
    let pull = 0
    let touching = false
    let bounceFrame = 0
    // The page being stretched at the bottom fits the screen (moves the content).
    let shortPage = false

    const paintTop = (px: number, animate: boolean) => {
      pull = px
      content.classList.toggle('ptr__content--dragging', !animate)
      indicator.classList.toggle('ptr__indicator--dragging', !animate)
      content.style.transform = px > 0 ? `translateY(${px}px)` : ''
      // The large title stretches a little, like iOS.
      content.style.setProperty('--stretch', String(Math.min(0.06, px / 1500)))
      indicator.style.setProperty('--pull', `${px}px`)
      // Without a reload there is no arrow: the content only stretches.
      const progress = refreshable ? Math.min(1, px / PULL_TRIGGER) : 0
      indicator.style.setProperty('--progress', String(progress))
    }

    /** Past the bottom by `px`; letting go (`animate`) shrinks it back with the spring. */
    const paintBottom = (px: number, animate: boolean) => {
      if (shortPage) {
        content.classList.toggle('ptr__content--dragging', !animate)
        content.style.transform = px > 0 ? `translateY(${-px}px)` : ''
        return
      }
      tail.classList.toggle('ptr__tail--dragging', !animate)
      tail.style.height = `${px}px`
      if (!animate && px > 0) window.scrollTo(0, scrollMax())
    }

    const stopBounce = () => {
      if (!bounceFrame) return
      cancelAnimationFrame(bounceFrame)
      bounceFrame = 0
      paintBottom(0, true)
    }

    const onStart = (e: TouchEvent) => {
      touching = true
      stopBounce()
      start = null
      if (refreshingRef.current || e.touches.length !== 1) return
      // Never under an open sheet (the number pad lives there) or on the bars.
      if (document.body.style.overflow === 'hidden') return
      if (e.target instanceof Element && e.target.closest(NOT_THE_PAGE)) return
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY }
      locked = false
      lastY = start.y
      mode = null
    }

    const onMove = (e: TouchEvent) => {
      if (!start) return
      const { clientX: x, clientY: y } = e.touches[0]
      if (!mode) {
        if (!locked) {
          const dx = x - start.x
          const dy = y - start.y
          // A sideways swipe (chips, swipe rows) is never the page's.
          if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
            start = null
            return
          }
          if (Math.abs(dy) < 8) return
          locked = true
        }
        const step = y - lastY
        lastY = y
        // Pulled at the edge, from the start or after scrolling into it.
        if (step > 0 && atTop()) mode = 'top'
        else if (step < 0 && atBottom()) mode = 'bottom'
        if (!mode) return
        if (mode === 'bottom') shortPage = isShort()
        anchor = y
        if (e.cancelable) e.preventDefault()
        return
      }
      const px = mode === 'top' ? resist(y - anchor) : resist(anchor - y)
      if (px === 0) {
        // Back past where it started: the page scrolls normally again.
        if (mode === 'top') paintTop(0, false)
        else paintBottom(0, false)
        mode = null
        lastY = y
        return
      }
      if (e.cancelable) e.preventDefault()
      if (mode === 'top') paintTop(px, false)
      else paintBottom(px, false)
    }

    const onEnd = async () => {
      touching = false
      const ended = mode
      start = null
      mode = null
      if (ended === 'bottom') return paintBottom(0, true)
      if (ended !== 'top') return
      if (!refreshable || pull < PULL_TRIGGER) return paintTop(0, true)
      refreshingRef.current = true
      setRefreshing(true)
      paintTop(PULL_HOLD, true)
      const minimum = new Promise((ok) => setTimeout(ok, MIN_SPIN_MS))
      await Promise.allSettled([queryClient.refetchQueries({ type: 'active' }), minimum])
      refreshingRef.current = false
      setRefreshing(false)
      paintTop(0, true)
    }

    // A fast scroll (after the finger lets go) that hits the bottom overshoots
    // a little and springs back, instead of stopping dead.
    let last = { y: window.scrollY, t: performance.now() }
    const onScroll = () => {
      const now = { y: window.scrollY, t: performance.now() }
      const speed = now.t > last.t ? (now.y - last.y) / (now.t - last.t) : 0
      const arrived = last.y < scrollMax() - 1 && atBottom()
      last = now
      if (!arrived || touching || mode || bounceFrame || reducedMotion()) return
      const distance = bounceDistance(speed)
      if (!distance) return
      const begin = now.t
      shortPage = false
      const out = (t: number) => {
        const k = Math.min(1, (t - begin) / BOUNCE_OUT_MS)
        paintBottom(distance * (1 - (1 - k) ** 3), false)
        if (k < 1) bounceFrame = requestAnimationFrame(out)
        else {
          bounceFrame = 0
          paintBottom(0, true)
        }
      }
      bounceFrame = requestAnimationFrame(out)
    }

    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: false })
    window.addEventListener('touchend', onEnd)
    window.addEventListener('touchcancel', onEnd)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', onEnd)
      window.removeEventListener('scroll', onScroll)
      if (bounceFrame) cancelAnimationFrame(bounceFrame)
      paintTop(0, true)
      paintBottom(0, true)
    }
  }, [refreshable, queryClient])

  return (
    <>
      <div
        ref={indicatorRef}
        className={`ptr__indicator${refreshing ? ' ptr__indicator--refreshing' : ''}`}
        role="status"
        aria-live="polite"
      >
        <Icon name="refresh" size={22} strokeWidth={2} className="ptr__icon" />
        <span className="visually-hidden">{refreshing ? 'Actualizando…' : ''}</span>
      </div>
      <div ref={contentRef} className="ptr__content">
        {children}
      </div>
      <div ref={tailRef} className="ptr__tail" aria-hidden="true" />
    </>
  )
}
