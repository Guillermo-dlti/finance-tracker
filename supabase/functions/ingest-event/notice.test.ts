// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { reviewMessage } from '../_shared/notifications/messages'
import { ingestNotice } from './notice'
import type { IngestDraft } from './sources/types'

// Invented data only.
const draft: IngestDraft = {
  type: 'expense',
  amount_cents: 8990,
  occurred_on: '2027-01-10',
  account_id: null,
  to_account_id: null,
  description: 'CAFETERIA EJEMPLO',
  merchant: 'CAFETERIA EJEMPLO',
  concept: null,
}

describe('ingestNotice', () => {
  it('notifies a new movement like an email import', () => {
    const notice = ingestNotice('created', 'tx-1', draft)!
    expect(reviewMessage(notice, false)).toEqual({
      title: 'Nueva compra',
      body: '$89.90 en CAFETERIA EJEMPLO · Toca para revisar',
      url: '/por-revisar',
      tag: 'review-tx-1',
    })
  })

  it('says only the amount without a merchant', () => {
    const notice = ingestNotice('created', 'tx-1', {
      ...draft,
      merchant: null,
      description: 'Pago con Wallet',
    })!
    expect(reviewMessage(notice, false).body).toBe('$89.90 · Toca para revisar')
  })

  it('says nothing about a duplicate', () => {
    expect(ingestNotice('duplicate', 'tx-1', draft)).toBeNull()
  })
})
