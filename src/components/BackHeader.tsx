import { Link } from 'react-router'

/** Header for screens outside the tab bar, with an explicit back link. */
export function BackHeader({ title, backTo }: { title: string; backTo: string }) {
  return (
    <header className="back-header">
      <Link to={backTo} className="back-header__back" aria-label="Atrás">
        ‹ Atrás
      </Link>
      <h1 className="back-header__title">{title}</h1>
    </header>
  )
}
