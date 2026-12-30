// Which push notification an event produces, if any.

import type { ReviewDraft } from '../_shared/notifications/messages.ts'
import type { IngestDraft } from './sources/types.ts'

/**
 * A new movement in "Por revisar" notifies, with the same message as an email
 * import; one that was already there (duplicate) does not.
 */
export function ingestNotice(
  outcome: 'created' | 'duplicate',
  transactionId: string,
  draft: IngestDraft,
): ReviewDraft | null {
  if (outcome !== 'created') return null
  return {
    transactionId,
    type: draft.type,
    amountCents: draft.amount_cents,
    // Without a merchant only the amount is said, not "Pago con Wallet".
    merchant: draft.merchant,
    description: draft.merchant ?? '',
  }
}
