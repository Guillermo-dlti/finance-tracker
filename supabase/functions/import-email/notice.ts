// Which push notification an import produces, if any.

import type { TransactionDraft } from './classify.ts'
import type { ReviewDraft } from '../_shared/notifications/messages.ts'

export type ImportStatus = 'imported' | 'duplicate' | 'ignored' | 'unrecognized' | 'no_account'

export type ImportNotice =
  | { kind: 'new_review'; draft: ReviewDraft }
  | { kind: 'unrecognized_email' }

const FAILED = new Set(['unrecognized', 'no_account'])

/**
 * A new transaction in "Por revisar" always notifies. A failed email notifies
 * only the first time it fails: the Apps Script resends failures, and a
 * message reprocessed after fixing the parser must not notify again.
 */
export function importNotice(
  previousStatus: string | null,
  status: ImportStatus,
  imported?: { transactionId: string; draft: TransactionDraft },
): ImportNotice | null {
  if (status === 'imported' && imported) {
    const { transactionId, draft } = imported
    return {
      kind: 'new_review',
      draft: {
        transactionId,
        type: draft.type,
        amountCents: draft.amount_cents,
        merchant: draft.merchant,
        description: draft.description,
      },
    }
  }
  if (FAILED.has(status) && !(previousStatus && FAILED.has(previousStatus))) {
    return { kind: 'unrecognized_email' }
  }
  return null
}
