import { Icon } from '../../components/Icon'
import { centsToInput, formatCents } from '../../lib/money'
import type { Person } from '../../lib/types'
import { shareCents, sharesSum, type ShareRow } from './debtEntry'
import { splitEqually } from './debts'

/**
 * "¿Alguien te debe parte?" on an expense: one row per person with what they
 * owe. The expense counts in full until they pay.
 */
export function ShareFields({
  people,
  totalCents,
  rows,
  onChange,
  loan = false,
}: {
  people: Person[]
  /** The expense amount as typed so far, or null if it is not valid yet. */
  totalCents: number | null
  rows: ShareRow[]
  onChange: (rows: ShareRow[]) => void
  /** The expense is in "Préstamos": someone owes it in full. */
  loan?: boolean
}) {
  const used = new Set(rows.map((r) => r.personId))
  const owed = sharesSum(rows, totalCents)
  const mine = totalCents === null ? null : totalCents - owed
  const available = people.filter((p) => !p.archived && !used.has(p.id))
  const title = loan ? '¿A quién le prestaste?' : '¿Alguien te debe parte?'

  function update(index: number, patch: Partial<ShareRow>) {
    onChange(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)))
  }

  function add() {
    const first = rows.length === 0
    // Later rows propose what is still yours; a loan's first row owes it all.
    const left = totalCents === null ? 0 : totalCents - owed
    onChange([
      ...rows,
      {
        personId: first && available.length === 1 ? available[0].id : '',
        amount: !first && left > 0 ? centsToInput(left) : '',
        paidCents: 0,
        full: loan && first,
      },
    ])
  }

  // "Todo": the last row (the person just added) takes what is still yours.
  const lastIndex = rows.length - 1
  const othersCents =
    lastIndex >= 0 ? sharesSum(rows.filter((_, i) => i !== lastIndex), totalCents) : 0
  const leftForLast = totalCents === null ? 0 : totalCents - othersCents
  const lastName =
    lastIndex >= 0 ? people.find((p) => p.id === rows[lastIndex].personId)?.name : undefined

  function assignRest() {
    if (lastIndex < 0 || leftForLast <= 0) return
    update(lastIndex, { amount: centsToInput(leftForLast), full: false })
  }

  function divideEqually() {
    if (!totalCents) return
    const parts = splitEqually(totalCents, rows.length)
    onChange(rows.map((r, i) => ({ ...r, amount: centsToInput(parts[i]), full: false })))
  }

  const anyone = people.some((p) => !p.archived)
  if (rows.length === 0 && !anyone) {
    return loan ? (
      <p className="section__footer">
        Para anotar a quién le prestaste, agrega a la persona en Más → Personas.
      </p>
    ) : null
  }
  // Folded into one row until used, so quick entry stays short.
  if (rows.length === 0 && !loan) {
    return (
      <div className="group">
        <button type="button" className="row split-add" onClick={add}>
          ¿Alguien te debe parte?
        </button>
      </div>
    )
  }

  return (
    <section className="section" aria-labelledby="shares-title">
      <div className="section__header">
        <h3 className="section__title" id="shares-title">
          {title}
        </h3>
        {rows.length > 0 && totalCents ? (
          <span className="section__actions">
            <button
              type="button"
              className="section__action"
              aria-label={`Todo lo que queda a ${lastName ?? `la parte ${rows.length}`}`}
              disabled={leftForLast <= 0}
              onClick={assignRest}
            >
              Todo
            </button>
            <button type="button" className="section__action" onClick={divideEqually}>
              Dividir en partes iguales
            </button>
          </span>
        ) : null}
      </div>
      <ul className="group">
        {rows.map((row, index) => {
          const options = people.filter(
            (p) => p.id === row.personId || (!p.archived && !used.has(p.id)),
          )
          const n = index + 1
          return (
            <li key={index} className="row split-row">
              <select
                className="split-row__category"
                aria-label={`Persona de la parte ${n}`}
                value={row.personId}
                disabled={row.paidCents > 0}
                onChange={(e) => update(index, { personId: e.target.value })}
              >
                <option value="">Persona</option>
                {options.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <input
                className="split-row__amount"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                aria-label={`Monto de la parte ${n}`}
                value={row.full ? (totalCents ? centsToInput(totalCents) : '') : row.amount}
                onChange={(e) => update(index, { amount: e.target.value, full: false })}
              />
              <button
                type="button"
                className="icon-button split-row__remove"
                aria-label={`Quitar la parte ${n}`}
                disabled={row.paidCents > 0}
                onClick={() => onChange(rows.filter((_, i) => i !== index))}
              >
                <Icon name="close" size={18} strokeWidth={2} />
              </button>
            </li>
          )
        })}
        <li>
          <button
            type="button"
            className="row split-add"
            disabled={available.length === 0}
            onClick={add}
          >
            + Agregar persona
          </button>
        </li>
      </ul>
      <div className="section__footer">
        {rows.some((r) => r.paidCents > 0) && (
          <p>
            {rows
              .filter((r) => r.paidCents > 0)
              .map((r) => {
                const name = people.find((p) => p.id === r.personId)?.name ?? 'Persona'
                return `${name} ya te pagó ${formatCents(r.paidCents)}`
              })
              .join(' · ')}
          </p>
        )}
        {mine !== null && rows.some((r) => shareCents(r, totalCents)) && (
          <p className={`split-total${mine < 0 ? ' split-total--over' : ''}`} aria-live="polite">
            {mine < 0 ? `Repartiste ${formatCents(-mine)} de más` : `Te toca ${formatCents(mine)}`}
          </p>
        )}
        <p>
          {loan
            ? 'El préstamo cuenta como gasto hasta que te paguen; su pago lo cubre como reembolso.'
            : 'El gasto cuenta completo hasta que te paguen; cada pago baja lo que te costó.'}
        </p>
      </div>
    </section>
  )
}
