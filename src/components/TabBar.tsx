import { NavLink } from 'react-router'
import { usePendingCount } from '../data/review'

const tabs = [
  {
    to: '/',
    label: 'Inicio',
    end: true,
    icon: (
      <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />
    ),
  },
  {
    to: '/movimientos',
    label: 'Movimientos',
    end: false,
    icon: <path d="M4 6h16M4 12h16M4 18h10" />,
  },
  {
    to: '/por-revisar',
    label: 'Por revisar',
    end: false,
    icon: (
      <>
        <path d="M22 12h-6l-2 3h-4l-2-3H2" />
        <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
      </>
    ),
  },
  {
    to: '/presupuesto',
    label: 'Presupuesto',
    end: false,
    icon: (
      <>
        <path d="M21.2 15.9A10 10 0 1 1 8 2.8" />
        <path d="M22 12A10 10 0 0 0 12 2v10z" />
      </>
    ),
  },
  {
    to: '/graficas',
    label: 'Gráficas',
    end: false,
    icon: <path d="M3 3v18h18M8 17v-5M13 17V8M18 17v-9" />,
  },
]

export function TabBar() {
  const pendingCount = usePendingCount().data ?? 0
  return (
    <nav className="tabbar" aria-label="Navegación principal">
      {tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.end}
          className={({ isActive }) => `tabbar__item${isActive ? ' tabbar__item--active' : ''}`}
          aria-label={
            tab.to === '/por-revisar' && pendingCount > 0
              ? `${tab.label}, ${pendingCount} pendientes`
              : undefined
          }
        >
          {tab.to === '/por-revisar' && pendingCount > 0 && (
            <span className="tabbar__badge" aria-hidden="true">
              {pendingCount > 99 ? '99+' : pendingCount}
            </span>
          )}
          <svg
            className="tabbar__icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {tab.icon}
          </svg>
          <span>{tab.label}</span>
        </NavLink>
      ))}
    </nav>
  )
}
