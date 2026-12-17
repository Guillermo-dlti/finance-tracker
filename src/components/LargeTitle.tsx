import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from './Icon'

/** How far (px) the page scrolls while the large title turns into the bar. */
const COLLAPSE_DISTANCE = 44
/** The back chevron and its gap, beside the label (see .nav-bar__back). */
const BACK_CHEVRON_WIDTH = 24

/**
 * iOS large title. On scroll it shrinks and fades while a glass bar slides in
 * at the top with the small title (and the back link / action, if any).
 * Progress goes in `--collapse` (0 → 1) so CSS does the drawing.
 */
export function LargeTitle({
  title,
  back,
  subtitle,
  action,
}: {
  title: string
  /**
   * Link to the parent screen, e.g. { to: '/mas', label: 'Más' }. `onClick`
   * may take over (e.g. go back in history with a transition).
   */
  back?: { to: string; label: string; onClick?: (e: MouseEvent<HTMLAnchorElement>) => void }
  subtitle?: ReactNode
  /** Control at the right, e.g. "Editar"; also shown in the compact bar. */
  action?: ReactNode
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const backSideRef = useRef<HTMLSpanElement>(null)
  const backLabelRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const root = rootRef.current
    const heading = headingRef.current
    const bar = barRef.current
    if (!root || !heading || !bar) return
    let frame = 0
    let collapsed: boolean | null = null
    const update = () => {
      frame = 0
      // Distance scrolled past the top of the heading, measured each frame so
      // it follows content that loads later above it.
      const top = heading.getBoundingClientRect().top + window.scrollY
      const progress = Math.min(1, Math.max(0, (window.scrollY - top + 8) / COLLAPSE_DISTANCE))
      root.style.setProperty('--collapse', progress.toFixed(3))
      const nowCollapsed = progress >= 1
      if (nowCollapsed !== collapsed) {
        collapsed = nowCollapsed
        root.toggleAttribute('data-collapsed', collapsed)
        // The bar can only be reached while it is shown.
        bar.inert = !collapsed
        if (collapsed) bar.removeAttribute('aria-hidden')
        else bar.setAttribute('aria-hidden', 'true')
      }
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  // Compact bar: when the back label doesn't fit beside the title, only the
  // chevron shows (like iOS), instead of the label running under the title.
  useEffect(() => {
    const bar = barRef.current
    const side = backSideRef.current
    const label = backLabelRef.current
    if (!bar || !side || !label || typeof ResizeObserver === 'undefined') return
    const check = () => {
      // Full width of the label, measured with it showing (scrollWidth ignores
      // the clipping). Measured each time: on mount the screen may not be laid out yet.
      bar.removeAttribute('data-back-short')
      const labelWidth = label.scrollWidth
      if (labelWidth === 0) return
      bar.toggleAttribute('data-back-short', labelWidth + BACK_CHEVRON_WIDTH > side.clientWidth)
    }
    check()
    const observer = new ResizeObserver(check)
    // The side, not the label: hiding the label must not set off another check.
    observer.observe(side)
    return () => observer.disconnect()
  }, [back?.label, title])

  return (
    <div ref={rootRef} className="large-title-block">
      {/* Compact bar, hidden (inert) until the large title scrolls away. */}
      <div ref={barRef} className="nav-bar">
        <span ref={backSideRef} className="nav-bar__side">
          {back && (
            <Link
              to={back.to}
              className="nav-bar__back"
              aria-label={`Volver a ${back.label}`}
              onClick={back.onClick}
            >
              <Icon name="chevronLeft" size={22} strokeWidth={2.2} />
              <span ref={backLabelRef} className="nav-bar__back-label">
                {back.label}
              </span>
            </Link>
          )}
        </span>
        <span className="nav-bar__title" aria-hidden="true">
          {title}
        </span>
        <span className="nav-bar__side nav-bar__side--end">{action}</span>
      </div>

      {back && (
        <Link
          to={back.to}
          className="back-header__back"
          aria-label={`Volver a ${back.label}`}
          onClick={back.onClick}
        >
          <Icon name="chevronLeft" size={22} strokeWidth={2.2} />
          {back.label}
        </Link>
      )}
      <div className="title-bar">
        <div className="title-bar__text">
          <h1 ref={headingRef} className="large-title large-title--collapsible">
            {title}
          </h1>
          {subtitle && <p className="screen__subtitle">{subtitle}</p>}
        </div>
        {action}
      </div>
    </div>
  )
}
