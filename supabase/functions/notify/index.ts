// notify: sends Web Push notifications.
//
// Requests (POST, JSON):
//   From pg_cron, header x-cron-token:  {} or { at: ISO time } → runs the
//     notifications due at that time (Mexico City). `at` exists for manual
//     tests (docs/notificaciones.md); only the cron token can use it.
//     200 { outcomes: [{ userId, job, result | error }] }
//   From the app, Authorization: Bearer <access token>: { action: 'test' }
//     → sends "Notificación de prueba" to the user's devices.
//     200 { status, delivered?, removed?, failed? }
//   401 bad credentials, 400 bad request, 405 wrong method, 500 server error.
//
// Deployed with --no-verify-jwt: the cron has no user JWT, so both kinds of
// caller are checked here. Uses the service_role key, which bypasses RLS:
// every query filters by user_id.

import { createClient } from '@supabase/supabase-js'
import { testMessage } from '../_shared/notifications/messages.ts'
import { sendToUser, supabasePushStore, vapidKeysFromEnv, webPushSender } from '../_shared/push.ts'
import { bearerToken, isCronCall } from './auth.ts'
import { supabaseNotifyData } from './data.ts'
import { runScheduled } from './jobs.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(status: number, data: unknown): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, 'content-type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' })

  const env = (name: string) => Deno.env.get(name)
  let body: Record<string, unknown> = {}
  try {
    const parsed = await req.json()
    if (typeof parsed === 'object' && parsed !== null) body = parsed
  } catch {
    body = {}
  }

  const db = createClient(env('SUPABASE_URL')!, env('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  try {
    const cronToken = req.headers.get('x-cron-token')
    if (cronToken !== null) {
      if (!(await isCronCall(cronToken, env))) return json(401, { error: 'unauthorized' })
      let instant = new Date()
      if (typeof body.at === 'string') {
        instant = new Date(body.at)
        if (Number.isNaN(instant.getTime())) return json(400, { error: 'bad_request' })
      }
      const sender = webPushSender(vapidKeysFromEnv(env))
      const outcomes = await runScheduled(supabaseNotifyData(db), supabasePushStore(db), sender, instant)
      for (const o of outcomes) {
        if (o.error) console.error(`notify: ${o.job} failed for a user: ${o.error}`)
      }
      return json(200, { outcomes })
    }

    const jwt = bearerToken(req.headers.get('authorization'))
    if (!jwt) return json(401, { error: 'unauthorized' })
    const { data, error } = await db.auth.getUser(jwt)
    if (error || !data.user) return json(401, { error: 'unauthorized' })

    if (body.action !== 'test') return json(400, { error: 'bad_request' })
    const result = await sendToUser(supabasePushStore(db), webPushSender(vapidKeysFromEnv(env)), {
      userId: data.user.id,
      kind: 'test',
      build: testMessage,
    })
    return json(200, result)
  } catch (error) {
    const message = error instanceof Error ? error.message : JSON.stringify(error)
    console.error(`notify: ${message}`)
    return json(500, { error: 'server_error' })
  }
})
