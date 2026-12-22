// Authentication of the iPhone Shortcuts: a personal token from Más → Ajustes
// → Atajos de iPhone, sent as "Authorization: Bearer stk_…". Only its sha256
// is stored (api_tokens.token_hash); use_api_token looks it up and records
// the use. Never log the token.

/** "stk_" + 64 hex characters, as create_api_token makes them. */
const TOKEN_FORMAT = /^stk_[0-9a-f]{64}$/

/** The token of an "Authorization: Bearer …" header, if it has the right shape. */
export function bearerToken(header: string | null): string | null {
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header ?? '')
  if (!match || !TOKEN_FORMAT.test(match[1])) return null
  return match[1]
}

/** sha256 of the token in lowercase hex, as api_tokens.token_hash stores it. */
export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}
