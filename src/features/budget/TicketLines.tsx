import type { ReactNode } from 'react'
import { formatCents } from '../../lib/money'

export interface TicketLine {
  label: ReactNode
  cents: number
  /** "−" subtracts the line (gray, with the sign); "=" is a result: bold, under a rule. */
  op?: '−' | '='
  /** over: coral, for "Te pasaste por". */
  tone?: 'accent' | 'over'
}

/**
 * A receipt-like card of operations, e.g.
 *   Ingresos planeados   $40,000.00
 *   Ahorro (20 %)        −$8,000.00
 *   ─────────────────────────────
 *   Puedes gastar        $32,000.00
 */
export function TicketLines({ lines, label }: { lines: TicketLine[]; label?: string }) {
  return (
    <dl className="group ticket" aria-label={label}>
      {lines.map((line, i) => {
        const classes = ['ticket__row']
        if (line.op === '−') classes.push('ticket__row--minus')
        if (line.op === '=') classes.push('ticket__row--result')
        if (line.tone) classes.push(`ticket__row--${line.tone}`)
        // Subtracting a negative amount adds it.
        const amount =
          line.op !== '−'
            ? formatCents(line.cents)
            : line.cents < 0
              ? `+${formatCents(-line.cents)}`
              : `−${formatCents(line.cents)}`
        return (
          <div key={i} className={classes.join(' ')}>
            <dt>{line.label}</dt>
            <dd>{amount}</dd>
          </div>
        )
      })}
    </dl>
  )
}
