import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from './Icon'
import { PULL_HOLD, PULL_TRIGGER, resist } from './pullResistance'

/** The spinner shows at least this long, so a fast reload still reads as one. */
const MIN_SPIN_MS = 600

/**
 * Pull down at the top of the page to reload every query on screen. The
 * content follows the finger with an elastic resistance; an arrow turns
 * with the pull and spins while reloading.
 */
export function PullToRefresh({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const queryClient = useQueryClient()
  const contentRef = useRef<HTMLDivElement>(null)
  const indicatorRef = useRef<HTMLDivElement>(null)
  const [refreshing, setRefreshing] = useState(false)
  const refreshingRef = useRef(false)

  useEffect(() => {
    const content = contentRef.current
    const indicator = indicatorRef.current
    if (!enabled || !content || !indicator) return
    let start: { x: number; y: number } | null = null
    let pulling = false
    let pull = 0

    const paint = (px: number, animate: boolean) => {
      pull = px
      content.classList.toggle('ptr__content--dragging', !animate)
      indicator.classList.toggle('ptr__indicator--dragging', !animate)
      content.style.transform = px > 0 ? `translateY(${px}px)` : ''
      // The large title stretches a little, like iOS.
      content.style.setProperty('--stretch', String(Math.min(0.06, px / 1500)))
      indicator.style.setProperty('--pull', `${px}px`)
      indicator.style.setProperty('--progress', String(Math.min(1, px / PULL_TRIGGER)))
    }

    const onStart = (e: TouchEvent) => {
      // Only at the very top, never under an open sheet, and not mid-reload.
      if (window.scrollY > 0 || refreshingRef.current) return
      if (document.body.style.overflow === 'hidden' || e.touches.length !== 1) return
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY }
      pulling = false
    }

    const onMove = (e: TouchEvent) => {
      if (!start) return
      const dx = e.touches[0].clientX - start.x
      const dy = e.touches[0].clientY - start.y
      if (!pulling) {
        // A sideways swipe (chips, rows) or a scroll up is not a pull.
        if (Math.abs(dx) > Math.abs(dy) || dy < 0) {
          if (Math.abs(dx) > 8 || dy < -8) start = null
          return
        }
        if (dy < 8) return
        pulling = true
      }
      if (e.cancelable) e.preventDefault()
      paint(resist(dy - 8), false)
    }

    const onEnd = async () => {
      if (!start) return
      start = null
      if (!pulling) return
      pulling = false
      if (pull < PULL_TRIGGER) return paint(0, true)
      refreshingRef.current = true
      setRefreshing(true)
      paint(PULL_HOLD, true)
      const minimum = new Promise((ok) => setTimeout(ok, MIN_SPIN_MS))
      await Promise.allSettled([queryClient.refetchQueries({ type: 'active' }), minimum])
      refreshingRef.current = false
      setRefreshing(false)
      paint(0, true)
    }

    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: false })
    window.addEventListener('touchend', onEnd)
    window.addEventListener('touchcancel', onEnd)
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', onEnd)
      paint(0, true)
    }
  }, [enabled, queryClient])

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
    </>
  )
}
