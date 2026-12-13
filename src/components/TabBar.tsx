import { NavLink } from 'react-router'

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
]

export function TabBar() {
  return (
    <nav className="tabbar" aria-label="Navegación principal">
      {tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.end}
          className={({ isActive }) => `tabbar__item${isActive ? ' tabbar__item--active' : ''}`}
        >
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
