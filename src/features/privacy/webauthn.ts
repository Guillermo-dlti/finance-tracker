// Face ID through WebAuthn: a platform passkey for this site, used only to
// ask the device "is the owner here?".
//
// The check is local on purpose: no server receives the assertion or checks
// its signature, so the challenge is just random bytes. Someone who controls
// the page could skip it, and that is fine: "Ocultar saldos" is a curtain
// against glances, not a lock, and the balances are already in memory.
//
// Safari only shows Face ID inside a user gesture, so callers must reach
// these functions straight from the tap, with no await before them.

import type { StoredPasskey } from './balancePrivacy'

export type PasskeyFailure = 'cancelled' | 'failed'

export type RegisterResult = { ok: true; passkey: StoredPasskey } | { ok: false; reason: PasskeyFailure }
export type VerifyResult = { ok: true } | { ok: false; reason: PasskeyFailure }

/** WebAuthn with a platform authenticator (Face ID, Touch ID) can be tried here. */
export function passkeysAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential === 'function' &&
    typeof navigator.credentials?.create === 'function' &&
    typeof navigator.credentials?.get === 'function'
  )
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(length))
}

export function toBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let binary = ''
  for (const b of view) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/**
 * NotAllowedError is what iOS gives both when the person cancels Face ID and
 * when the passkey was deleted (after its own "no passkeys" sheet): the two
 * cannot be told apart, so both count as a cancel here.
 */
function failure(error: unknown): PasskeyFailure {
  return error instanceof DOMException && error.name === 'NotAllowedError' ? 'cancelled' : 'failed'
}

/**
 * Registers a platform passkey (asks for Face ID). With the user handle of a
 * previous one, the device replaces it instead of keeping both.
 */
export async function registerPasskey(userId?: string): Promise<RegisterResult> {
  const handle = userId ? fromBase64Url(userId) : randomBytes(16)
  try {
    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: randomBytes(32),
        rp: { id: window.location.hostname, name: 'Stack' },
        // No personal data: the name only labels the passkey in Passwords.
        user: { id: handle, name: 'Stack', displayName: 'Stack · saldos' },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        attestation: 'none',
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null
    if (!credential) return { ok: false, reason: 'failed' }
    return { ok: true, passkey: { id: toBase64Url(credential.rawId), userId: toBase64Url(handle) } }
  } catch (error) {
    return { ok: false, reason: failure(error) }
  }
}

/** Asks for Face ID with the stored passkey. Resolving is enough: see the note above. */
export async function verifyPasskey(credentialId: string): Promise<VerifyResult> {
  try {
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: randomBytes(32),
        rpId: window.location.hostname,
        allowCredentials: [
          { type: 'public-key', id: fromBase64Url(credentialId), transports: ['internal'] },
        ],
        userVerification: 'required',
        timeout: 60_000,
      },
    })
    return assertion ? { ok: true } : { ok: false, reason: 'failed' }
  } catch (error) {
    return { ok: false, reason: failure(error) }
  }
}

/** The WebAuthn calls, swappable in tests. */
export interface PasskeyApi {
  available: () => boolean
  register: (userId?: string) => Promise<RegisterResult>
  verify: (credentialId: string) => Promise<VerifyResult>
}

export const webAuthnPasskeys: PasskeyApi = {
  available: passkeysAvailable,
  register: registerPasskey,
  verify: verifyPasskey,
}
