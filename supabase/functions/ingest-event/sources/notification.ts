// Santander app notifications. No reader yet: the events are kept (with their
// text) as errors, so the first real examples are there to write it from.
// When it exists: parse `event.text` into a draft here, with tests and
// invented fixtures, and return { draft }.

import type { IngestEvent } from '../payload.ts'
import type { SourceResult } from './types.ts'

export function notificationDraft(_event: IngestEvent): SourceResult {
  return { unsupported: 'Sin lector de notificaciones todavía' }
}
