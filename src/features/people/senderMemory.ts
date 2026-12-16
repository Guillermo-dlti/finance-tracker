import type { Person, PersonSender } from '../../lib/types'
import { senderKey } from './debts'

/** "Recordar esta cuenta para {persona}": the switch shown when linking a payment. */
export interface SenderMemory {
  title: string
  /** Where the switch starts. */
  defaultOn: boolean
  /** Why it starts off, if it does. */
  note: string | null
}

/**
 * Whether to offer remembering the sender (SPEI merchant) of a payment for its
 * person. Nothing to offer without a sender, when it is already remembered for
 * that person, or while its history is unknown (`otherMovements` undefined).
 * It starts on, unless the sender is remembered for someone else or has
 * confirmed movements that pay no debt (an allowance from a parent, say).
 */
export function senderMemory(
  merchant: string | null | undefined,
  person: Person,
  senders: PersonSender[],
  people: Person[],
  otherMovements: number | undefined,
): SenderMemory | null {
  const key = senderKey(merchant)
  if (!key || otherMovements === undefined) return null
  const remembered = senders.find((s) => s.sender_key === key)
  if (remembered?.person_id === person.id) return null

  const title = `Recordar esta cuenta para ${person.name}`
  if (remembered) {
    const other = people.find((p) => p.id === remembered.person_id)?.name ?? 'otra persona'
    return {
      title,
      defaultOn: false,
      note: `Ya está recordada para ${other}. Si la enciendes, se recordará para ${person.name} en su lugar.`,
    }
  }
  if (otherMovements > 0) {
    return {
      title,
      defaultOn: false,
      note:
        otherMovements === 1
          ? 'Esta cuenta ya tiene 1 movimiento que no es pago de deudas.'
          : `Esta cuenta ya tiene ${otherMovements} movimientos que no son pagos de deudas.`,
    }
  }
  return { title, defaultOn: true, note: null }
}
