/**
 * Empty inbox: a check mark that draws itself inside a circle that pops in,
 * once, when the last transaction is reviewed or the screen opens empty.
 */
export function AllCaughtUp() {
  return (
    <div className="caught-up">
      <svg className="caught-up__mark" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
        <circle className="caught-up__circle" cx="32" cy="32" r="30" />
        <path className="caught-up__check" d="M20 33.5 28.5 42 45 24" pathLength={1} />
      </svg>
      <p className="caught-up__title">Todo al día</p>
      <p className="caught-up__text">
        Aquí aparecen las compras y movimientos que llegan por correo de Santander.
      </p>
    </div>
  )
}
