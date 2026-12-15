import type { CSSProperties } from 'react'
import { Link, useLocation, type Location } from 'react-router'
import { Icon, type IconName } from './Icon'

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

/** Floating glass capsule with the four sections. */
export function TabBar() {
  const pathname = tabPath(useLocation())
  const activeIndex = tabs.findIndex((tab) => isActive(tab, pathname))
  return (
    <nav
      className="tabbar"
      aria-label="Secciones"
      style={{ '--tab-count': tabs.length, '--tab-index': activeIndex } as CSSProperties}
    >
      {activeIndex >= 0 && <span className="tabbar__pill" aria-hidden="true" />}
      {tabs.map((tab) => {
        const active = isActive(tab, pathname)
        return (
          <Link
            key={tab.to}
            to={tab.to}
            className={`tabbar__item${active ? ' tabbar__item--active' : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            <Icon name={tab.icon} />
            <span className="tabbar__label">{tab.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
