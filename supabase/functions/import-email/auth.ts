// Authentication of the Apps Script that sends the emails.
//
// Today there is a single token and a single user, both stored as function
// secrets (IMPORT_TOKEN, IMPORT_USER_ID). To support one token per user later,
// only this function changes: hash the received token and look it up in a
// table like import_tokens(token_hash, user_id).

export type Env = (name: string) => string | undefined

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MIN_TOKEN_LENGTH = 32

async function sha256(text: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return new Uint8Array(digest)
}

/** Compares two strings in constant time (by comparing their hashes). */
async function safeEqual(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([sha256(a), sha256(b)])
  let diff = 0
  for (let i = 0; i < ha.length; i++) diff |= ha[i] ^ hb[i]
  return diff === 0
}

/** Returns the user the token belongs to, or null if it is not valid. */
export async function authenticate(token: string | null, env: Env): Promise<string | null> {
  const expected = env('IMPORT_TOKEN')
  const userId = env('IMPORT_USER_ID')
  if (!expected || expected.length < MIN_TOKEN_LENGTH || !userId || !UUID.test(userId)) {
    console.error('import-email: IMPORT_TOKEN or IMPORT_USER_ID secret missing or invalid')
    return null
  }
  if (!token) return null
  return (await safeEqual(token, expected)) ? userId : null
}
