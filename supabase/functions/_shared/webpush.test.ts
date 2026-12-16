import { describe, expect, it } from 'vitest'
import {
  base64UrlDecode,
  base64UrlEncode,
  buildPushRequest,
  concat,
  encryptPayload,
  hkdf,
  vapidAuthorization,
  type VapidKeys,
} from './webpush.ts'

const encoder = new TextEncoder()

/** A browser-side subscription: its ECDH key pair and auth secret. */
async function makeSubscriber() {
  const keys = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
    'deriveBits',
  ])) as CryptoKeyPair
  const publicRaw = new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey))
  const auth = crypto.getRandomValues(new Uint8Array(16))
  return { keys, p256dh: base64UrlEncode(publicRaw), auth: base64UrlEncode(auth), publicRaw, authRaw: auth }
}

/** What the browser does on receipt (RFC 8291 §3.4), written independently of encryptPayload. */
async function decrypt(body: Uint8Array<ArrayBuffer>, subscriber: Awaited<ReturnType<typeof makeSubscriber>>) {
  const salt = body.slice(0, 16)
  const recordSize = new DataView(body.buffer, body.byteOffset).getUint32(16)
  const idLength = body[20]
  const asPublic = body.slice(21, 21 + idLength)
  const ciphertext = body.slice(21 + idLength)
  const asKey = await crypto.subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const ecdh = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, subscriber.keys.privateKey, 256),
  )
  const ikm = await hkdf(
    subscriber.authRaw,
    ecdh,
    concat(encoder.encode('WebPush: info\0'), subscriber.publicRaw, asPublic),
    32,
  )
  const cek = await hkdf(salt, ikm, encoder.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, encoder.encode('Content-Encoding: nonce\0'), 12)
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt'])
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, ciphertext))
  return { recordSize, idLength, plain }
}

async function makeVapidKeys(): Promise<VapidKeys> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
  const publicRaw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  return { publicKey: base64UrlEncode(publicRaw), privateKey: jwk.d!, subject: 'https://example.invalid' }
}

describe('base64url', () => {
  it('round-trips bytes without padding', () => {
    const bytes = new Uint8Array([0, 251, 255, 62, 63, 1])
    const text = base64UrlEncode(bytes)
    expect(text).not.toMatch(/[+/=]/)
    expect(base64UrlDecode(text)).toEqual(bytes)
  })
})

describe('encryptPayload', () => {
  it('produces an aes128gcm body the subscriber can decrypt', async () => {
    const subscriber = await makeSubscriber()
    const payload = JSON.stringify({ title: 'Nueva compra', body: '$185.00 en CAFETERIA', url: '/por-revisar' })
    const body = await encryptPayload(subscriber, encoder.encode(payload))
    const { recordSize, idLength, plain } = await decrypt(body, subscriber)
    expect(recordSize).toBe(4096)
    expect(idLength).toBe(65)
    // Payload followed by the last-record delimiter 0x02.
    expect(plain[plain.length - 1]).toBe(2)
    expect(new TextDecoder().decode(plain.slice(0, -1))).toBe(payload)
  })

  it('uses a fresh key and salt for every message', async () => {
    const subscriber = await makeSubscriber()
    const a = await encryptPayload(subscriber, encoder.encode('x'))
    const b = await encryptPayload(subscriber, encoder.encode('x'))
    expect(base64UrlEncode(a)).not.toBe(base64UrlEncode(b))
  })

  it('rejects malformed subscription keys', async () => {
    await expect(encryptPayload({ p256dh: 'AAAA', auth: 'AAAA' }, encoder.encode('x'))).rejects.toThrow(
      'invalid subscription keys',
    )
  })
})

describe('vapidAuthorization', () => {
  it('signs a JWT for the push service origin that verifies with the public key', async () => {
    const keys = await makeVapidKeys()
    const now = new Date('2026-12-15T12:00:00Z')
    const header = await vapidAuthorization('https://web.push.apple.com/QAbc/def', keys, now)
    const match = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(header)
    expect(match).not.toBeNull()
    const [, head, claims, signature, k] = match!
    expect(k).toBe(keys.publicKey)
    expect(JSON.parse(new TextDecoder().decode(base64UrlDecode(head)))).toEqual({ typ: 'JWT', alg: 'ES256' })
    expect(JSON.parse(new TextDecoder().decode(base64UrlDecode(claims)))).toEqual({
      aud: 'https://web.push.apple.com',
      exp: Math.floor(now.getTime() / 1000) + 43200,
      sub: 'https://example.invalid',
    })
    const publicKey = await crypto.subtle.importKey(
      'raw',
      base64UrlDecode(keys.publicKey),
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    )
    const valid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      publicKey,
      base64UrlDecode(signature),
      encoder.encode(`${head}.${claims}`),
    )
    expect(valid).toBe(true)
  })
})

describe('buildPushRequest', () => {
  it('sets the Web Push headers', async () => {
    const subscriber = await makeSubscriber()
    const keys = await makeVapidKeys()
    const request = await buildPushRequest(
      { endpoint: 'https://push.example.invalid/sub', p256dh: subscriber.p256dh, auth: subscriber.auth },
      '{"title":"x"}',
      keys,
      { ttl: 86400, urgency: 'normal' },
    )
    expect(request.method).toBe('POST')
    expect(request.headers.get('Content-Encoding')).toBe('aes128gcm')
    expect(request.headers.get('TTL')).toBe('86400')
    expect(request.headers.get('Urgency')).toBe('normal')
    expect(request.headers.get('Authorization')).toMatch(/^vapid t=.+, k=/)
    const body = new Uint8Array(await request.arrayBuffer())
    const { plain } = await decrypt(body, subscriber)
    expect(new TextDecoder().decode(plain.slice(0, -1))).toBe('{"title":"x"}')
  })
})

// RFC 8291, Appendix A ("Intermediate Values for Encryption"): fixed keys and
// salt from the RFC, checked against its published intermediate values.
describe('RFC 8291 test vector', () => {
  const rfc = {
    plaintext: 'V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24',
    asPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
    asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
    uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
    uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
    salt: 'DGv6ra1nlYgDCS1FRnbzlw',
    auth: 'BTBZMqHH6r4Tts7J_aSIgg',
    ecdhSecret: 'kyrL1jIIOHEzg3sM2ZWRHDRB62YACZhhSlknJ672kSs',
    ikm: 'S4lYMb_L0FxCeq0WhDx813KgSYqU26kOyzWUdsXYyrg',
    cek: 'oIhVW04MRdy2XN9CiKLxTg',
    nonce: '4h_95klXJ5E_qnoN',
  }

  async function ecdhPair(publicKey: string, privateKey: string): Promise<CryptoKeyPair> {
    const raw = base64UrlDecode(publicKey)
    const jwk = {
      kty: 'EC',
      crv: 'P-256',
      x: base64UrlEncode(raw.slice(1, 33)),
      y: base64UrlEncode(raw.slice(33, 65)),
    }
    const algorithm = { name: 'ECDH', namedCurve: 'P-256' }
    return {
      publicKey: await crypto.subtle.importKey('jwk', jwk, algorithm, true, []),
      privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: privateKey }, algorithm, true, [
        'deriveBits',
      ]),
    }
  }

  it('derives the published ECDH secret, IKM, CEK and nonce', async () => {
    const as = await ecdhPair(rfc.asPublic, rfc.asPrivate)
    const uaKey = await crypto.subtle.importKey(
      'raw',
      base64UrlDecode(rfc.uaPublic),
      { name: 'ECDH', namedCurve: 'P-256' },
      false,
      [],
    )
    const ecdh = new Uint8Array(
      await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, as.privateKey, 256),
    )
    expect(base64UrlEncode(ecdh)).toBe(rfc.ecdhSecret)
    const keyInfo = concat(
      encoder.encode('WebPush: info\0'),
      base64UrlDecode(rfc.uaPublic),
      base64UrlDecode(rfc.asPublic),
    )
    const ikm = await hkdf(base64UrlDecode(rfc.auth), ecdh, keyInfo, 32)
    expect(base64UrlEncode(ikm)).toBe(rfc.ikm)
    const salt = base64UrlDecode(rfc.salt)
    expect(base64UrlEncode(await hkdf(salt, ikm, encoder.encode('Content-Encoding: aes128gcm\0'), 16))).toBe(rfc.cek)
    expect(base64UrlEncode(await hkdf(salt, ikm, encoder.encode('Content-Encoding: nonce\0'), 12))).toBe(rfc.nonce)
  })

  it('encrypts the RFC plaintext so the RFC user agent can read it', async () => {
    const body = await encryptPayload(
      { p256dh: rfc.uaPublic, auth: rfc.auth },
      base64UrlDecode(rfc.plaintext),
      { senderKeys: await ecdhPair(rfc.asPublic, rfc.asPrivate), salt: base64UrlDecode(rfc.salt) },
    )
    // Header as in the RFC: salt, record size 4096, key id length 65, as_public.
    expect(base64UrlEncode(body.slice(0, 21 + 65))).toBe(
      base64UrlEncode(
        concat(base64UrlDecode(rfc.salt), new Uint8Array([0, 0, 16, 0, 65]), base64UrlDecode(rfc.asPublic)),
      ),
    )
    expect(base64UrlEncode(body).startsWith('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z')).toBe(true)
    const subscriber = {
      keys: await ecdhPair(rfc.uaPublic, rfc.uaPrivate),
      publicRaw: base64UrlDecode(rfc.uaPublic),
      authRaw: base64UrlDecode(rfc.auth),
      p256dh: rfc.uaPublic,
      auth: rfc.auth,
    }
    const { plain } = await decrypt(body, subscriber)
    expect(base64UrlEncode(plain.slice(0, -1))).toBe(rfc.plaintext)
  })
})
