import type { ReactNode } from 'react'
import { formatCents } from '../../lib/money'

export interface TicketLine {
  label: ReactNode
  cents: number
  /** "−" subtracts the line; "=" is a result, drawn under a rule. */
  op?: '−' | '='
  /** Larger result line. */
  strong?: boolean
  tone?: 'income' | 'expense'
}

/**
 * A receipt-like list of operations, e.g.
 *     Ingresos planeados   $40,000.00
 *   − Ahorro (20 %)        −$8,000.00
 *   = Puedes gastar        $32,000.00
 */
export function TicketLines({ lines, label }: { lines: TicketLine[]; label?: string }) {
  return (
    <dl className="ticket" aria-label={label}>
      {lines.map((line, i) => {
        const classes = ['ticket__row']
        if (line.op === '=') classes.push('ticket__row--result')
        if (line.strong) classes.push('ticket__row--strong')
        // Subtracting a negative amount adds it.
        const amount =
          line.op !== '−'
            ? formatCents(line.cents)
            : line.cents < 0
              ? `+${formatCents(-line.cents)}`
              : `−${formatCents(line.cents)}`
        return (
          <div key={i} className={classes.join(' ')}>
            <dt>
              <span className="ticket__op" aria-hidden="true">
                {line.op ?? ''}
              </span>
              {line.label}
            </dt>
            <dd className={line.tone ? `amount--${line.tone}` : undefined}>{amount}</dd>
          </div>
        )
      })}
    </dl>
  )
}
