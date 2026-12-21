import { useRef } from 'react'
import { Link, useLocation, useNavigate, type Location } from 'react-router'
import { Icon, type IconName } from './Icon'
import { useLensScrub } from './useLensScrub'

interface Tab {
  to: string
  label: string
  icon: IconName
  /** Paths (besides `to` and its children) that belong to this tab. */
  also?: string[]
}

const tabs: Tab[] = [
  // The review inbox and account details are opened from Home.
  { to: '/', label: 'Inicio', icon: 'home', also: ['/por-revisar', '/cuentas'] },
  { to: '/movimientos', label: 'Movimientos', icon: 'list' },
  { to: '/presupuesto', label: 'Presupuesto', icon: 'budget' },
  { to: '/mas', label: 'Más', icon: 'more' },
]

const within = (path: string, base: string) => path === base || path.startsWith(`${base}/`)

/** Path that decides the tab: the review inbox counts for the screen that opened it. */
function tabPath({ pathname, state }: Location): string {
  const from = (state as { from?: string } | null)?.from
  return within(pathname, '/por-revisar') && from === '/mas' ? '/mas' : pathname
}

function isActive(tab: Tab, path: string): boolean {
  if (tab.to === '/') return path === '/' || (tab.also ?? []).some((p) => within(path, p))
  return within(path, tab.to)
}

/**
 * Floating glass capsule with the four sections and a glass lens on the
 * current one. Dragging sideways over it scrubs like the SegmentedControl
 * (useLensScrub): the lens follows the finger and only on release goes to the
 * nearest tab. A plain tap is the link's own click.
 */
export function TabBar() {
  const pathname = tabPath(useLocation())
  const navigate = useNavigate()
  const itemRefs = useRef<(HTMLElement | null)[]>([])
  const activeIndex = tabs.findIndex((tab) => isActive(tab, pathname))
  const { rootRef, ready, scrubbing, hover, lens, skipClick, handlers } = useLensScrub({
    count: tabs.length,
    selected: activeIndex,
    itemRefs,
    onCommit: (index) => navigate(tabs[index].to),
  })
  return (
    <nav
      ref={rootRef}
      className="tabbar"
      aria-label="Secciones"
      data-ready={ready || undefined}
      data-scrubbing={scrubbing || undefined}
      {...handlers}
    >
      {lens && (
        <span
          className="tabbar__lens"
          aria-hidden="true"
          style={{ transform: `translateX(${lens.left}px)`, width: lens.width }}
        >
          <span className="tabbar__lens-glass" />
        </span>
      )}
      {tabs.map((tab, i) => (
        <Link
          key={tab.to}
          ref={(el) => {
            itemRefs.current[i] = el
          }}
          to={tab.to}
          className="tabbar__item"
          aria-current={i === activeIndex ? 'page' : undefined}
          data-lit={i === hover || undefined}
          draggable={false}
          onClick={(event) => {
            // A scrub ends with a click on the tab under the finger: the
            // release already navigated.
            if (skipClick.current) event.preventDefault()
          }}
        >
          <Icon name={tab.icon} />
          <span className="tabbar__label">{tab.label}</span>
        </Link>
      ))}
    </nav>
  )
}
