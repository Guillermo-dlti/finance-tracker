import { describe, expect, it } from 'vitest'
import type { TransactionDraft } from './classify.ts'
import { importNotice } from './notice.ts'

// Invented purchase.
const draft: TransactionDraft = {
  type: 'expense',
  amount_cents: 18500,
  occurred_on: '2026-12-10',
  account_id: 'acc-1',
  to_account_id: null,
  description: 'CAFETERIA',
  merchant: 'CAFETERIA',
  concept: null,
}

describe('importNotice', () => {
  it('announces a new transaction to review', () => {
    expect(importNotice(null, 'imported', { transactionId: 'tx-1', draft })).toEqual({
      kind: 'new_review',
      draft: {
        transactionId: 'tx-1',
        type: 'expense',
        amountCents: 18500,
        merchant: 'CAFETERIA',
        description: 'CAFETERIA',
      },
    })
  })

  it('announces an email that fails for the first time', () => {
    expect(importNotice(null, 'unrecognized')).toEqual({ kind: 'unrecognized_email' })
    expect(importNotice(null, 'no_account')).toEqual({ kind: 'unrecognized_email' })
    expect(importNotice('ignored', 'unrecognized')).toEqual({ kind: 'unrecognized_email' })
  })

  it('does not repeat when a failed email is reprocessed', () => {
    expect(importNotice('unrecognized', 'unrecognized')).toBeNull()
    expect(importNotice('no_account', 'unrecognized')).toBeNull()
    expect(importNotice('unrecognized', 'no_account')).toBeNull()
  })

  it('stays quiet for duplicates and ignored emails', () => {
    expect(importNotice('imported', 'duplicate')).toBeNull()
    expect(importNotice(null, 'duplicate')).toBeNull()
    expect(importNotice(null, 'ignored')).toBeNull()
  })

  it('announces a failed email fixed by the parser once it imports', () => {
    expect(importNotice('unrecognized', 'imported', { transactionId: 'tx-2', draft })?.kind).toBe('new_review')
  })
})
