// One reader per source. Adding a source: a file here and a line below.

import type { IngestEvent } from '../payload.ts'
import { notificationDraft } from './notification.ts'
import type { SourceContext, SourceResult } from './types.ts'
import { walletDraft } from './wallet.ts'

export function toDraft(event: IngestEvent, context: SourceContext): SourceResult {
  switch (event.source) {
    case 'wallet':
      return { draft: walletDraft(event, context.cards, context.accounts, context.receivedAt) }
    case 'notification':
      return notificationDraft(event)
  }
}
