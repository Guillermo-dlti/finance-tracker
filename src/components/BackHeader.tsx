import { Link } from 'react-router'
import { Icon } from './Icon'

/** Header of a pushed screen: "‹ Parent" link, then the large title. */
export function BackHeader({
  title,
  backTo,
  backLabel,
}: {
  title: string
  backTo: string
  /** Name of the screen it goes back to. */
  backLabel: string
}) {
  return (
    <header className="back-header">
      <Link to={backTo} className="back-header__back" aria-label={`Volver a ${backLabel}`}>
        <Icon name="chevronLeft" size={22} strokeWidth={2.2} />
        {backLabel}
      </Link>
      <h1 className="large-title">{title}</h1>
    </header>
  )
}
