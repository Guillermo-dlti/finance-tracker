// Sends one notification to every device of a user, honoring their
// preferences and, for notifications that must not repeat, claiming them in
// notification_log first. Data access and delivery are interfaces so the
// logic can be tested without a database or a push service.

import type { SupabaseClient } from '@supabase/supabase-js'
import type { NotificationKind, PushMessage } from './notifications/messages.ts'
import { buildPushRequest, type PushTarget, type VapidKeys } from './webpush.ts'

export interface Preferences {
  new_review: boolean
  unrecognized_email: boolean
  budget: boolean
  card: boolean
  weekly: boolean
  month_start: boolean
  hide_amounts: boolean
}

/** A user without a preferences row gets these (same as the column defaults). */
export const DEFAULT_PREFERENCES: Preferences = {
  new_review: true,
  unrecognized_email: true,
  budget: true,
  card: true,
  weekly: true,
  month_start: true,
  hide_amounts: false,
}

export interface Subscription extends PushTarget {
  id: string
}

/** A notification_log key: kind plus period, e.g. budget_80 + "2026-12". */
export interface Claim {
  kind: 'budget_80' | 'budget_100' | 'card_cut' | 'card_payment' | 'weekly' | 'month_start'
  periodKey: string
}

export interface PushStore {
  preferences(userId: string): Promise<Preferences>
  subscriptions(userId: string): Promise<Subscription[]>
  deleteSubscription(id: string): Promise<void>
  /** Inserts the log row; true only for the call that inserted it. */
  claim(userId: string, claim: Claim): Promise<boolean>
}

export interface PushSender {
  /** Delivers the JSON payload; resolves with the push service's HTTP status. */
  send(target: Subscription, payload: string): Promise<number>
}

export type SendResult =
  | { status: 'sent'; delivered: number; removed: number; failed: number }
  | { status: 'disabled' | 'no_devices' | 'already_sent' | 'nothing_to_send' }

export interface SendRequest {
  userId: string
  /** Preference that turns it off; 'test' ignores preferences. */
  kind: NotificationKind
  /** Text, built once preferences are known (hide_amounts); null skips it. */
  build: (hideAmounts: boolean) => PushMessage | null
  /**
   * Log keys to claim before sending. The first decides: if it was already
   * claimed nothing is sent. The rest are claimed along (e.g. reaching 100 %
   * also settles the 80 % notice of the month).
   */
  claims?: Claim[]
}

const GONE = new Set([404, 410])

export async function sendToUser(
  store: PushStore,
  sender: PushSender,
  request: SendRequest,
): Promise<SendResult> {
  const prefs = await store.preferences(request.userId)
  if (request.kind !== 'test' && !prefs[request.kind]) return { status: 'disabled' }

  const subscriptions = await store.subscriptions(request.userId)
  if (subscriptions.length === 0) return { status: 'no_devices' }

  const message = request.build(prefs.hide_amounts)
  if (!message) return { status: 'nothing_to_send' }

  const [first, ...rest] = request.claims ?? []
  if (first) {
    if (!(await store.claim(request.userId, first))) return { status: 'already_sent' }
    for (const claim of rest) await store.claim(request.userId, claim)
  }

  const payload = JSON.stringify(message)
  let delivered = 0
  let removed = 0
  let failed = 0
  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        const status = await sender.send(sub, payload)
        if (status >= 200 && status < 300) delivered++
        else if (GONE.has(status)) {
          await store.deleteSubscription(sub.id)
          removed++
        } else {
          failed++
          console.error(`push: ${new URL(sub.endpoint).host} answered ${status}`)
        }
      } catch (error) {
        failed++
        console.error(`push: delivery failed: ${error instanceof Error ? error.message : error}`)
      }
    }),
  )
  return { status: 'sent', delivered, removed, failed }
}

/** PushStore over Supabase with the service_role key: every query filters by user. */
export function supabasePushStore(db: SupabaseClient): PushStore {
  return {
    async preferences(userId) {
      const { data, error } = await db
        .from('notification_preferences')
        .select('new_review, unrecognized_email, budget, card, weekly, month_start, hide_amounts')
        .eq('user_id', userId)
        .maybeSingle()
      if (error) throw error
      return data ?? DEFAULT_PREFERENCES
    },
    async subscriptions(userId) {
      const { data, error } = await db
        .from('push_subscriptions')
        .select('id, endpoint, p256dh, auth')
        .eq('user_id', userId)
      if (error) throw error
      return data
    },
    async deleteSubscription(id) {
      const { error } = await db.from('push_subscriptions').delete().eq('id', id)
      if (error) throw error
    },
    async claim(userId, claim) {
      const { data, error } = await db
        .from('notification_log')
        .upsert(
          { user_id: userId, kind: claim.kind, period_key: claim.periodKey },
          { onConflict: 'user_id,kind,period_key', ignoreDuplicates: true },
        )
        .select('id')
      if (error) throw error
      return data.length > 0
    },
  }
}

/** Reads the VAPID keys from the function's secrets. */
export function vapidKeysFromEnv(env: (name: string) => string | undefined): VapidKeys {
  const publicKey = env('VAPID_PUBLIC_KEY')
  const privateKey = env('VAPID_PRIVATE_KEY')
  const subject = env('VAPID_SUBJECT')
  if (!publicKey || !privateKey || !subject) {
    throw new Error('VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY or VAPID_SUBJECT secret missing')
  }
  return { publicKey, privateKey, subject }
}

/** PushSender over HTTP: one day to live, normal urgency. */
export function webPushSender(keys: VapidKeys, fetcher: typeof fetch = fetch): PushSender {
  return {
    async send(target, payload) {
      const request = await buildPushRequest(target, payload, keys, { ttl: 86400, urgency: 'normal' })
      const response = await fetcher(request)
      await response.body?.cancel()
      return response.status
    },
  }
}
