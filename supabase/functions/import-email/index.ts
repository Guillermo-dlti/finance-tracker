// import-email: receives a Santander notification from the Gmail Apps Script
// and stores it as a transaction pending review.
//
// Request:  POST, header x-import-token, JSON { messageId, receivedAt, subject, body }
// Response: 200 { status: 'imported' | 'duplicate' | 'unrecognized' | 'no_account' }
//           JSON { ping: true } only checks the token: 200 { status: 'pong' }
//           400 bad request, 401 bad token, 405 wrong method, 500 server error
//
// Idempotent: sending the same messageId again answers 'duplicate', so the
// Apps Script can resend without creating duplicates. A message that failed
// before (unrecognized / no_account) is processed again, so after fixing the
// parser it can be reprocessed.
//
// Uses the service_role key, which only exists in the function's environment.
// It bypasses RLS, so every query below filters by user_id explicitly.

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { authenticate } from './auth.ts'
import { classify, type AccountRef, type TransactionDraft } from './classify.ts'
import { toPlainText } from './htmlToText.ts'
import { parseSantander } from './parsers/santander.ts'

interface EmailPayload {
  messageId: string
  receivedAt: string | null
  subject: string
  body: string
}

type ImportStatus = 'imported' | 'duplicate' | 'unrecognized' | 'no_account'

const MAX_BODY = 100_000

function json(status: number, data: unknown): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function readPayload(data: unknown): EmailPayload | null {
  if (typeof data !== 'object' || data === null) return null
  const { messageId, receivedAt, subject, body } = data as Record<string, unknown>
  if (typeof messageId !== 'string' || messageId.length < 1 || messageId.length > 200) return null
  if (typeof body !== 'string') return null
  if (subject !== undefined && typeof subject !== 'string') return null
  let received: string | null = null
  if (typeof receivedAt === 'string' && !Number.isNaN(Date.parse(receivedAt))) {
    received = new Date(receivedAt).toISOString()
  }
  return {
    messageId,
    receivedAt: received,
    subject: (subject ?? '').slice(0, 500),
    body: body.slice(0, MAX_BODY),
  }
}

/** Escapes LIKE wildcards so ilike works as a case-insensitive equality. */
function likeExact(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`)
}

interface Suggestion {
  categoryId: string | null
  coversCategoryId: string | null
}

class Importer {
  constructor(
    private db: SupabaseClient,
    private userId: string,
    private email: EmailPayload,
  ) {}

  async run(): Promise<{ status: ImportStatus; transactionId?: string }> {
    const previous = await this.previousImport()
    if (previous?.status === 'imported') return { status: 'duplicate' }

    const existing = await this.transactionForMessage()
    if (existing) {
      await this.logImported(existing)
      return { status: 'duplicate', transactionId: existing }
    }

    // Some emails have no text part: getPlainBody() then returns the HTML.
    // The log keeps the original body so the app can show both versions.
    const parsed = parseSantander(this.email.subject, toPlainText(this.email.body))
    if (!parsed) {
      await this.logFailure('unrecognized', 'El lector de Santander no reconoció el formato')
      return { status: 'unrecognized' }
    }

    const result = classify(parsed, await this.accounts())
    if ('error' in result) {
      await this.logFailure('no_account', result.detail)
      return { status: 'no_account' }
    }

    const draft = result.draft
    const [suggestion, duplicateOf] = await Promise.all([
      this.suggest(draft),
      this.findPossibleDuplicate(draft),
    ])

    const { data, error } = await this.db
      .from('transactions')
      .insert({
        user_id: this.userId,
        ...draft,
        category_id: suggestion.categoryId,
        covers_category_id: suggestion.coversCategoryId,
        possible_duplicate_of: duplicateOf,
        status: 'pending_review',
        source: 'gmail',
        email_message_id: this.email.messageId,
      })
      .select('id')
      .single()

    if (error) {
      // A concurrent request inserted the same message first.
      if (error.code === '23505') {
        const id = await this.transactionForMessage()
        if (id) {
          await this.logImported(id)
          return { status: 'duplicate', transactionId: id }
        }
      }
      throw error
    }

    await this.logImported(data.id)
    return { status: 'imported', transactionId: data.id }
  }

  private async previousImport(): Promise<{ status: string } | null> {
    const { data, error } = await this.db
      .from('email_imports')
      .select('status')
      .eq('user_id', this.userId)
      .eq('message_id', this.email.messageId)
      .maybeSingle()
    if (error) throw error
    return data
  }

  private async transactionForMessage(): Promise<string | null> {
    const { data, error } = await this.db
      .from('transactions')
      .select('id')
      .eq('user_id', this.userId)
      .eq('email_message_id', this.email.messageId)
      .maybeSingle()
    if (error) throw error
    return data?.id ?? null
  }

  private async accounts(): Promise<AccountRef[]> {
    const { data, error } = await this.db
      .from('accounts')
      .select('id, type, last_four, archived')
      .eq('user_id', this.userId)
    if (error) throw error
    return data
  }

  /**
   * Category (and, for refunds, the covered expense category) of the last
   * confirmed transaction from the same merchant and payment concept; then
   * from the same merchant; then a manual transaction whose description is
   * the merchant name. For SPEI the merchant is the sender, so the concept
   * tells apart different deposits from the same account. The budget month
   * is left automatic.
   */
  private async suggest(draft: TransactionDraft): Promise<Suggestion> {
    const none: Suggestion = { categoryId: null, coversCategoryId: null }
    if (draft.type === 'transfer' || !draft.merchant) return none

    const base = () =>
      this.db
        .from('transactions')
        .select('category_id, covers_category_id')
        .eq('user_id', this.userId)
        .eq('status', 'confirmed')
        .eq('type', draft.type)
        .not('category_id', 'is', null)
        .order('occurred_on', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(1)

    const attempts = [
      draft.concept
        ? () =>
            base()
              .ilike('merchant', likeExact(draft.merchant!))
              .ilike('concept', likeExact(draft.concept!))
        : null,
      () => base().ilike('merchant', likeExact(draft.merchant!)),
      () => base().eq('source', 'manual').ilike('description', likeExact(draft.description)),
    ]

    for (const attempt of attempts) {
      if (!attempt) continue
      const { data, error } = await attempt()
      if (error) throw error
      const row = data[0]
      if (row) {
        return {
          categoryId: row.category_id,
          coversCategoryId: await this.stillCovers(row.category_id, row.covers_category_id),
        }
      }
    }
    return none
  }

  /** Keeps a covered category only while the suggested category is still a refund. */
  private async stillCovers(
    categoryId: string | null,
    coversCategoryId: string | null,
  ): Promise<string | null> {
    if (!categoryId || !coversCategoryId) return null
    const { data, error } = await this.db
      .from('categories')
      .select('is_refund')
      .eq('id', categoryId)
      .maybeSingle()
    if (error) throw error
    return data?.is_refund ? coversCategoryId : null
  }

  /** A manual transaction with the same account, amount and date. */
  private async findPossibleDuplicate(draft: TransactionDraft): Promise<string | null> {
    let query = this.db
      .from('transactions')
      .select('id')
      .eq('user_id', this.userId)
      .eq('source', 'manual')
      .neq('status', 'discarded')
      .eq('occurred_on', draft.occurred_on)
      .eq('account_id', draft.account_id)
      .order('created_at', { ascending: false })
      .limit(1)

    if (draft.amount_cents === null) {
      // Card payment without amount: any manual transfer to that card that day.
      query = query.eq('type', 'transfer').eq('to_account_id', draft.to_account_id!)
    } else {
      query = query.eq('amount_cents', draft.amount_cents)
    }

    const { data, error } = await query
    if (error) throw error
    return data[0]?.id ?? null
  }

  private async logImported(transactionId: string): Promise<void> {
    await this.upsertLog({
      status: 'imported',
      error: null,
      body: null,
      transaction_id: transactionId,
      resolved: true,
    })
  }

  private async logFailure(status: 'unrecognized' | 'no_account', detail: string): Promise<void> {
    await this.upsertLog({
      status,
      error: detail,
      body: this.email.body,
      transaction_id: null,
      resolved: false,
    })
  }

  private async upsertLog(fields: Record<string, unknown>): Promise<void> {
    const { error } = await this.db.from('email_imports').upsert(
      {
        user_id: this.userId,
        message_id: this.email.messageId,
        received_at: this.email.receivedAt,
        subject: this.email.subject,
        ...fields,
      },
      { onConflict: 'user_id,message_id' },
    )
    if (error) throw error
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' })

  const userId = await authenticate(req.headers.get('x-import-token'), (name) =>
    Deno.env.get(name),
  )
  if (!userId) return json(401, { error: 'unauthorized' })

  let data: unknown
  try {
    data = await req.json()
  } catch {
    data = null
  }
  if ((data as { ping?: unknown } | null)?.ping === true) return json(200, { status: 'pong' })
  const payload = readPayload(data)
  if (!payload) return json(400, { error: 'bad_request' })

  const db = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  )

  try {
    const result = await new Importer(db, userId, payload).run()
    return json(200, result)
  } catch (error) {
    // Never log the email body: it holds personal data.
    const message = error instanceof Error ? error.message : JSON.stringify(error)
    console.error(`import-email: failed for message ${payload.messageId}: ${message}`)
    return json(500, { error: 'server_error' })
  }
})
