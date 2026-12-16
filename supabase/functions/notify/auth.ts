// Who may call notify: the hourly cron (x-cron-token, compared in constant
// time against the NOTIFY_CRON_TOKEN secret) or a signed-in user of the app
// (Authorization: Bearer <access token>, checked by Supabase Auth in index.ts).

export type Env = (name: string) => string | undefined

const MIN_TOKEN_LENGTH = 32

async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
}

/** Compares two strings in constant time (by comparing their hashes). */
async function safeEqual(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([sha256(a), sha256(b)])
  let diff = 0
  for (let i = 0; i < ha.length; i++) diff |= ha[i] ^ hb[i]
  return diff === 0
}

export async function isCronCall(token: string | null, env: Env): Promise<boolean> {
  const expected = env('NOTIFY_CRON_TOKEN')
  if (!expected || expected.length < MIN_TOKEN_LENGTH) {
    console.error('notify: NOTIFY_CRON_TOKEN secret missing or too short')
    return false
  }
  if (!token) return false
  return safeEqual(token, expected)
}

/** The bearer token of an Authorization header, or null. */
export function bearerToken(header: string | null): string | null {
  const match = /^Bearer\s+(\S+)$/i.exec(header ?? '')
  return match ? match[1] : null
}
