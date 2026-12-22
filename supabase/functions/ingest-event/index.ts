// ingest-event: receives a movement from an iPhone Shortcuts automation and
// saves it in "Por revisar", unless the same payment already arrived by
// another source (email). Plan and rules: docs/fuentes-plan.md; how to set up
// the automation: docs/atajos.md.
//
// Request:  POST, header Authorization: Bearer <personal token>, JSON
//           { source: "wallet" | "notification", occurred_at?, amount, merchant?, card?, text? }
// Response: 200 { status: 'created' | 'duplicate', transactionId }
//           400 { error: 'bad_request', detail }   the JSON is wrong
//           401 { error: 'unauthorized' }           missing, invalid or revoked token
//           405 method not allowed, 413 body too large
//           422 { error: 'unsupported_source', detail }  no reader for that source yet
//           500 { error: 'server_error' }
//
// Every authenticated request is logged in ingest_events with its outcome.
// The JSON itself is kept there only on error, to fix the shortcut.
//
// Uses the service_role key, which only exists in the function's environment.
// It bypasses RLS, so every query below filters by user_id explicitly.
// Never log the token or the payload.

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { suggestCategory } from '../_shared/suggest.ts'
import { bearerToken, hashToken } from './auth.ts'
import { readEvent, type EventSource, type IngestEvent } from './payload.ts'
import { toDraft } from './sources/index.ts'

const MAX_BODY_BYTES = 16 * 1024
/** Largest `raw` kept on an error (bytes of JSON). */
const MAX_RAW_BYTES = 8 * 1024

function json(status: number, data: unknown): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

interface Caller {
  userId: string
  tokenId: string
}

interface EventLog {
  source: EventSource | null
  event?: IngestEvent
  status: 'created' | 'duplicate' | 'error'
  error?: string
  transactionId?: string
  raw?: unknown
}

/** The JSON received, small enough to keep; otherwise only a mark. */
function rawForLog(raw: unknown): unknown {
  if (raw === undefined) return null
  const text = JSON.stringify(raw) ?? 'null'
  return new TextEncoder().encode(text).length <= MAX_RAW_BYTES ? raw : { truncated: true }
}

async function logEvent(db: SupabaseClient, caller: Caller, log: EventLog): Promise<void> {
  const { error } = await db.from('ingest_events').insert({
    user_id: caller.userId,
    token_id: caller.tokenId,
    source: log.source,
    occurred_at: log.event?.occurredAt ?? null,
    amount_cents: log.event?.amountCents ?? null,
    merchant: log.event?.merchant ?? null,
    card: log.event?.card ?? null,
    text: log.event?.text ?? null,
    status: log.status,
    error: log.error?.slice(0, 1000) ?? null,
    transaction_id: log.transactionId ?? null,
    raw: log.status === 'error' ? rawForLog(log.raw) : null,
  })
  if (error) throw error
}

async function authenticate(db: SupabaseClient, header: string | null): Promise<Caller | null> {
  const token = bearerToken(header)
  if (!token) return null
  const { data, error } = await db.rpc('use_api_token', { p_hash: await hashToken(token) })
  if (error) throw error
  const row = (data as { token_id: string; user_id: string }[] | null)?.[0]
  return row ? { userId: row.user_id, tokenId: row.token_id } : null
}

async function ingest(
  db: SupabaseClient,
  caller: Caller,
  event: IngestEvent,
  receivedAt: Date,
): Promise<Response> {
  const [cards, accounts] = await Promise.all([
    db.from('wallet_cards').select('card_name, account_id').eq('user_id', caller.userId),
    db.from('accounts').select('id, archived').eq('user_id', caller.userId),
  ])
  if (cards.error) throw cards.error
  if (accounts.error) throw accounts.error

  const result = toDraft(event, { cards: cards.data, accounts: accounts.data, receivedAt })
  if ('unsupported' in result) {
    await logEvent(db, caller, {
      source: event.source,
      event,
      status: 'error',
      error: result.unsupported,
      raw: { source: event.source },
    })
    return json(422, { error: 'unsupported_source', detail: result.unsupported })
  }
  if ('error' in result) {
    await logEvent(db, caller, { source: event.source, event, status: 'error', error: result.error })
    return json(400, { error: 'bad_request', detail: result.error })
  }

  const draft = result.draft
  const suggestion = await suggestCategory(db, caller.userId, draft)
  const { data, error } = await db
    .rpc('ingest_transaction', {
      p_user_id: caller.userId,
      p_source: event.source,
      p_tx: {
        ...draft,
        category_id: suggestion.categoryId,
        refund_splits: suggestion.refundSplits,
      },
    })
    .single<{ outcome: 'created' | 'duplicate'; transaction_id: string }>()
  if (error) throw error

  await logEvent(db, caller, {
    source: event.source,
    event,
    status: data.outcome,
    transactionId: data.transaction_id,
  })
  return json(200, { status: data.outcome, transactionId: data.transaction_id })
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' })
  const receivedAt = new Date()

  const db = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  )

  let caller: Caller | null = null
  try {
    caller = await authenticate(db, req.headers.get('authorization'))
  } catch (error) {
    const message = error instanceof Error ? error.message : JSON.stringify(error)
    console.error(`ingest-event: token lookup failed: ${message}`)
    return json(500, { error: 'server_error' })
  }
  if (!caller) return json(401, { error: 'unauthorized' })

  try {
    const body = await req.text()
    if (new TextEncoder().encode(body).length > MAX_BODY_BYTES) {
      await logEvent(db, caller, { source: null, status: 'error', error: 'Cuerpo de más de 16 KB' })
      return json(413, { error: 'too_large' })
    }
    let data: unknown
    try {
      data = JSON.parse(body)
    } catch {
      await logEvent(db, caller, {
        source: null,
        status: 'error',
        error: 'El cuerpo no es JSON válido',
        raw: { text: body.slice(0, 2000) },
      })
      return json(400, { error: 'bad_request', detail: 'El cuerpo no es JSON válido' })
    }

    const read = readEvent(data, receivedAt)
    if ('error' in read) {
      await logEvent(db, caller, { source: read.source, status: 'error', error: read.error, raw: data })
      return json(400, { error: 'bad_request', detail: read.error })
    }
    return await ingest(db, caller, read.event, receivedAt)
  } catch (error) {
    const message = error instanceof Error ? error.message : JSON.stringify(error)
    console.error(`ingest-event: failed for token ${caller.tokenId}: ${message}`)
    try {
      await logEvent(db, caller, { source: null, status: 'error', error: 'Error del servidor' })
    } catch {
      // The log is best effort here; the answer is already an error.
    }
    return json(500, { error: 'server_error' })
  }
})
