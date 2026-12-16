// Web Push with WebCrypto only, so it runs the same in Supabase Edge Runtime
// and in Node (tests): message encryption per RFC 8291 (aes128gcm, RFC 8188)
// and VAPID authentication per RFC 8292 (ES256 JWT).
//
// Keys use the usual web-push format: the public key is the uncompressed P-256
// point (65 bytes) and the private key the 32-byte scalar, both base64url.

export interface VapidKeys {
  publicKey: string
  privateKey: string
  /** "https://…" or "mailto:…": who to contact about this sender. */
  subject: string
}

export interface PushTarget {
  endpoint: string
  /** Client public key (65 bytes, base64url). */
  p256dh: string
  /** Client auth secret (16 bytes, base64url). */
  auth: string
}

export interface PushOptions {
  /** Seconds the push service keeps the message for an offline device. */
  ttl: number
  urgency: 'very-low' | 'low' | 'normal' | 'high'
  topic?: string
}

const encoder = new TextEncoder()

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function base64UrlDecode(text: string): Uint8Array<ArrayBuffer> {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let offset = 0
  for (const p of parts) {
    out.set(p, offset)
    offset += p.length
  }
  return out
}

/** HKDF-SHA-256 (extract and expand) of `length` bytes. */
export async function hkdf(
  salt: Uint8Array<ArrayBuffer>,
  ikm: Uint8Array<ArrayBuffer>,
  info: Uint8Array<ArrayBuffer>,
  length: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info },
    key,
    length * 8,
  )
  return new Uint8Array(bits)
}

/** Record size written in the aes128gcm header; one record is enough for a notification. */
const RECORD_SIZE = 4096

export interface EncryptOverrides {
  /** Fixed sender key pair and salt, only for tests. */
  senderKeys?: CryptoKeyPair
  salt?: Uint8Array<ArrayBuffer>
}

/** Encrypts a payload for one subscription (RFC 8291). Returns the request body. */
export async function encryptPayload(
  target: Pick<PushTarget, 'p256dh' | 'auth'>,
  payload: Uint8Array<ArrayBuffer>,
  overrides: EncryptOverrides = {},
): Promise<Uint8Array<ArrayBuffer>> {
  const uaPublic = base64UrlDecode(target.p256dh)
  const authSecret = base64UrlDecode(target.auth)
  if (uaPublic.length !== 65 || authSecret.length !== 16) {
    throw new Error('invalid subscription keys')
  }

  const senderKeys =
    overrides.senderKeys ??
    ((await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
      'deriveBits',
    ])) as CryptoKeyPair)
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', senderKeys.publicKey))
  const uaKey = await crypto.subtle.importKey(
    'raw',
    uaPublic,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  )
  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, senderKeys.privateKey, 256),
  )

  const keyInfo = concat(encoder.encode('WebPush: info\0'), uaPublic, asPublic)
  const ikm = await hkdf(authSecret, ecdhSecret, keyInfo, 32)
  const salt = overrides.salt ?? crypto.getRandomValues(new Uint8Array(16))
  const cek = await hkdf(salt, ikm, encoder.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, encoder.encode('Content-Encoding: nonce\0'), 12)

  // Single, last record: the payload followed by the 0x02 delimiter.
  const plaintext = concat(payload, new Uint8Array([2]))
  if (plaintext.length + 16 > RECORD_SIZE) throw new Error('payload too large')
  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, plaintext),
  )

  const header = new Uint8Array(21)
  header.set(salt, 0)
  new DataView(header.buffer).setUint32(16, RECORD_SIZE)
  header[20] = asPublic.length
  return concat(header, asPublic, ciphertext)
}

/** Imports the VAPID private key (d) with its public point (x, y) as an ES256 signing key. */
async function vapidSigningKey(keys: VapidKeys): Promise<CryptoKey> {
  const publicRaw = base64UrlDecode(keys.publicKey)
  if (publicRaw.length !== 65 || publicRaw[0] !== 4) throw new Error('invalid VAPID public key')
  return crypto.subtle.importKey(
    'jwk',
    {
      kty: 'EC',
      crv: 'P-256',
      d: keys.privateKey,
      x: base64UrlEncode(publicRaw.slice(1, 33)),
      y: base64UrlEncode(publicRaw.slice(33, 65)),
      ext: true,
    },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  )
}

/** The Authorization header for a push service (RFC 8292), valid for 12 hours. */
export async function vapidAuthorization(
  endpoint: string,
  keys: VapidKeys,
  now: Date = new Date(),
): Promise<string> {
  const audience = new URL(endpoint).origin
  const header = base64UrlEncode(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = base64UrlEncode(
    encoder.encode(
      JSON.stringify({
        aud: audience,
        exp: Math.floor(now.getTime() / 1000) + 12 * 60 * 60,
        sub: keys.subject,
      }),
    ),
  )
  const unsigned = `${header}.${claims}`
  // WebCrypto returns ECDSA signatures as r || s, which is what JWS uses.
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      await vapidSigningKey(keys),
      encoder.encode(unsigned),
    ),
  )
  return `vapid t=${unsigned}.${base64UrlEncode(signature)}, k=${keys.publicKey}`
}

/** Builds the HTTP request that delivers `payload` to one subscription. */
export async function buildPushRequest(
  target: PushTarget,
  payload: string,
  keys: VapidKeys,
  options: PushOptions,
): Promise<Request> {
  const body = await encryptPayload(target, encoder.encode(payload))
  const headers: Record<string, string> = {
    Authorization: await vapidAuthorization(target.endpoint, keys),
    'Content-Encoding': 'aes128gcm',
    'Content-Type': 'application/octet-stream',
    TTL: String(options.ttl),
    Urgency: options.urgency,
  }
  if (options.topic) headers.Topic = options.topic
  return new Request(target.endpoint, { method: 'POST', headers, body })
}
