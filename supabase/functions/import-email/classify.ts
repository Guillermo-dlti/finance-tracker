// Decides which transaction a parsed email becomes, given the user's accounts.
// Pure function: no database access, so it can be tested with Vitest.

import type { ParsedEmail } from './parsers/santander.ts'

export interface AccountRef {
  id: string
  type: 'cash' | 'debit' | 'credit' | string
  last_four: string[]
  archived: boolean
}

export interface TransactionDraft {
  type: 'expense' | 'income' | 'transfer'
  /** null only for card payments: the amount is filled in on review. */
  amount_cents: number | null
  occurred_on: string
  account_id: string
  to_account_id: string | null
  description: string
  merchant: string | null
  /** SPEI payment concept, to tell apart deposits from the same sender. */
  concept: string | null
}

export type ClassifyResult = { draft: TransactionDraft } | { error: 'no_account'; detail: string }

const MAX_TEXT = 200

/** Single spaces, trimmed, at most 200 characters. */
export function normalizeText(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT)
}

function merchantOf(...parts: (string | null | undefined)[]): string | null {
  const text = normalizeText(parts.filter(Boolean).join(' '))
  return text || null
}

export function classify(parsed: ParsedEmail, accounts: AccountRef[]): ClassifyResult {
  const active = accounts.filter((a) => !a.archived)
  const byLastFour = (lastFour: string) => active.find((a) => a.last_four.includes(lastFour))
  const missing = (lastFour: string) =>
    ({
      error: 'no_account',
      detail: `Ninguna cuenta activa tiene la terminación ${lastFour}`,
    }) as const

  switch (parsed.kind) {
    case 'credit_purchase':
    case 'debit_purchase': {
      const account = byLastFour(parsed.lastFour)
      if (!account) return missing(parsed.lastFour)
      return {
        draft: {
          type: 'expense',
          amount_cents: parsed.amountCents,
          occurred_on: parsed.date,
          account_id: account.id,
          to_account_id: null,
          description: normalizeText(parsed.merchant),
          merchant: merchantOf(parsed.merchant),
          concept: null,
        },
      }
    }

    case 'spei_in': {
      const account = byLastFour(parsed.lastFour)
      if (!account) return missing(parsed.lastFour)
      const description = [parsed.bank, parsed.concept].filter(Boolean).join(' · ')
      return {
        draft: {
          type: 'income',
          amount_cents: parsed.amountCents,
          occurred_on: parsed.date,
          account_id: account.id,
          to_account_id: null,
          description: normalizeText(description || 'Abono SPEI'),
          merchant: merchantOf('SPEI', parsed.bank, parsed.senderLastFour),
          concept: parsed.concept ? normalizeText(parsed.concept) || null : null,
        },
      }
    }

    case 'transfer_out': {
      const from = byLastFour(parsed.fromLastFour)
      if (!from) return missing(parsed.fromLastFour)
      const to = byLastFour(parsed.toLastFour)
      if (to && to.id === from.id) {
        return {
          error: 'no_account',
          detail: `Las terminaciones ${parsed.fromLastFour} y ${parsed.toLastFour} son de la misma cuenta`,
        }
      }
      if (to) {
        return {
          draft: {
            type: 'transfer',
            amount_cents: parsed.amountCents,
            occurred_on: parsed.date,
            account_id: from.id,
            to_account_id: to.id,
            description: 'Transferencia entre cuentas',
            merchant: null,
            concept: null,
          },
        }
      }
      // The destination is not one of my accounts: money leaves, an expense.
      return {
        draft: {
          type: 'expense',
          amount_cents: parsed.amountCents,
          occurred_on: parsed.date,
          account_id: from.id,
          to_account_id: null,
          description: normalizeText(
            `Transferencia a ${parsed.toBank ?? 'otra cuenta'} ·${parsed.toLastFour}`,
          ),
          merchant: merchantOf('TRANSFERENCIA', parsed.toBank, parsed.toLastFour),
          concept: null,
        },
      }
    }

    case 'card_payment': {
      const card = byLastFour(parsed.cardLastFour)
      if (!card) return missing(parsed.cardLastFour)
      // The email does not say which account paid: it must be the only
      // debit account with last-four digits registered.
      const debits = active.filter(
        (a) => a.type === 'debit' && a.last_four.length > 0 && a.id !== card.id,
      )
      if (debits.length !== 1) {
        return {
          error: 'no_account',
          detail:
            debits.length === 0
              ? 'No hay una cuenta de débito con terminaciones para el pago de la tarjeta'
              : 'Hay más de una cuenta de débito: no se sabe cuál pagó la tarjeta',
        }
      }
      return {
        draft: {
          type: 'transfer',
          amount_cents: null,
          occurred_on: parsed.date,
          account_id: debits[0].id,
          to_account_id: card.id,
          description: 'Pago de tarjeta',
          merchant: null,
          concept: null,
        },
      }
    }
  }
}
