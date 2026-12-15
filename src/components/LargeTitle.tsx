import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from './Icon'

/** How far (px) the page scrolls while the large title turns into the bar. */
const COLLAPSE_DISTANCE = 44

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
  /** Link to the parent screen, e.g. { to: '/mas', label: 'Más' }. */
  back?: { to: string; label: string }
  subtitle?: ReactNode
  /** Control at the right, e.g. "Editar"; also shown in the compact bar. */
  action?: ReactNode
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const barRef = useRef<HTMLDivElement>(null)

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

  return (
    <div ref={rootRef} className="large-title-block">
      {/* Compact bar, hidden (inert) until the large title scrolls away. */}
      <div ref={barRef} className="nav-bar">
        <span className="nav-bar__side">
          {back && (
            <Link to={back.to} className="nav-bar__back" aria-label={`Volver a ${back.label}`}>
              <Icon name="chevronLeft" size={22} strokeWidth={2.2} />
              {back.label}
            </Link>
          )}
        </span>
        <span className="nav-bar__title" aria-hidden="true">
          {title}
        </span>
        <span className="nav-bar__side nav-bar__side--end">{action}</span>
      </div>

      {back && (
        <Link to={back.to} className="back-header__back" aria-label={`Volver a ${back.label}`}>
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
