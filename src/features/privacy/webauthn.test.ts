import { afterEach, describe, expect, it, vi } from 'vitest'
import { fromBase64Url, registerPasskey, toBase64Url, verifyPasskey } from './webauthn'

function mockCredentials(create: unknown, get: unknown) {
  vi.stubGlobal('navigator', { ...navigator, credentials: { create, get } })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('base64url', () => {
  it('round-trips bytes', () => {
    const bytes = new Uint8Array([0, 251, 255, 62, 63, 1])
    const text = toBase64Url(bytes)
    expect(text).not.toMatch(/[+/=]/)
    expect([...fromBase64Url(text)]).toEqual([...bytes])
  })
})

describe('registerPasskey', () => {
  it('asks for a platform passkey with Face ID required and keeps its id', async () => {
    const create = vi.fn(async () => ({ rawId: new Uint8Array([1, 2, 3]).buffer }))
    mockCredentials(create, vi.fn())
    const result = await registerPasskey()
    expect(result).toEqual({ ok: true, passkey: { id: 'AQID', userId: expect.any(String) } })
    const { publicKey } = create.mock.calls[0][0 as never] as CredentialCreationOptions
    expect(publicKey?.authenticatorSelection).toEqual({
      authenticatorAttachment: 'platform',
      userVerification: 'required',
      residentKey: 'preferred',
    })
    expect(publicKey?.rp.id).toBe(window.location.hostname)
  })

  it('reuses the user handle when setting it up again', async () => {
    const create = vi.fn(async () => ({ rawId: new Uint8Array([9]).buffer }))
    mockCredentials(create, vi.fn())
    const result = await registerPasskey('dXNlci0x')
    expect(result.ok && result.passkey.userId).toBe('dXNlci0x')
  })

  it('tells a cancel from a failure', async () => {
    mockCredentials(
      vi.fn(async () => {
        throw new DOMException('cancelled', 'NotAllowedError')
      }),
      vi.fn(),
    )
    expect(await registerPasskey()).toEqual({ ok: false, reason: 'cancelled' })
    mockCredentials(
      vi.fn(async () => {
        throw new DOMException('nope', 'SecurityError')
      }),
      vi.fn(),
    )
    expect(await registerPasskey()).toEqual({ ok: false, reason: 'failed' })
  })
})

describe('verifyPasskey', () => {
  it('asks only for the stored passkey, with Face ID required', async () => {
    const get = vi.fn(async () => ({ id: 'AQID' }))
    mockCredentials(vi.fn(), get)
    expect(await verifyPasskey('AQID')).toEqual({ ok: true })
    const { publicKey } = get.mock.calls[0][0 as never] as CredentialRequestOptions
    expect(publicKey?.userVerification).toBe('required')
    const allowed = publicKey!.allowCredentials![0].id as Uint8Array
    expect([...allowed]).toEqual([1, 2, 3])
  })

  it('counts a NotAllowedError as a cancel', async () => {
    mockCredentials(
      vi.fn(),
      vi.fn(async () => {
        throw new DOMException('cancelled', 'NotAllowedError')
      }),
    )
    expect(await verifyPasskey('AQID')).toEqual({ ok: false, reason: 'cancelled' })
  })
})
