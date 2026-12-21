import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  HIDE_BALANCES_KEY,
  PASSKEY_KEY,
  REVEAL_MS,
  clearBalancePrivacy,
  isRevealed,
  readPasskey,
  revealRemaining,
} from './balancePrivacy'
import { useBalancePrivacyState } from './useBalancePrivacyState'
import type { PasskeyApi, RegisterResult, VerifyResult } from './webauthn'

/** Made-up passkey: any base64url text works, nothing checks it. */
const PASSKEY = { id: 'Y3JlZC0x', userId: 'dXNlci0x' }

function fakeApi(over: Partial<PasskeyApi> = {}) {
  return {
    available: vi.fn(() => true),
    register: vi.fn(async (): Promise<RegisterResult> => ({ ok: true, passkey: PASSKEY })),
    verify: vi.fn(async (): Promise<VerifyResult> => ({ ok: true })),
    ...over,
  } satisfies PasskeyApi
}

const cancelled = async (): Promise<VerifyResult> => ({ ok: false, reason: 'cancelled' })

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
  document.dispatchEvent(new Event('visibilitychange'))
}

/** Lets the WebAuthn promise and its .then run. */
const settle = () => act(async () => {})

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
})

afterEach(() => {
  vi.useRealTimers()
  setVisibility('visible')
})

describe('reveal timing', () => {
  it('counts five minutes from the reveal', () => {
    expect(isRevealed(null, 1000)).toBe(false)
    expect(isRevealed(1000, 1000 + REVEAL_MS - 1)).toBe(true)
    expect(isRevealed(1000, 1000 + REVEAL_MS)).toBe(false)
    expect(revealRemaining(1000, 1000 + 60_000)).toBe(REVEAL_MS - 60_000)
    expect(revealRemaining(1000, 1000 + REVEAL_MS + 5)).toBe(0)
  })
})

describe('useBalancePrivacyState', () => {
  it('starts on and covered', () => {
    const { result } = renderHook(() => useBalancePrivacyState(fakeApi()))
    expect(result.current.enabled).toBe(true)
    expect(result.current.hidden).toBe(true)
  })

  it('stays off once turned off', () => {
    localStorage.setItem(HIDE_BALANCES_KEY, '0')
    const { result } = renderHook(() => useBalancePrivacyState(fakeApi()))
    expect(result.current.enabled).toBe(false)
    expect(result.current.hidden).toBe(false)
  })

  it('reveals with the stored passkey and hides again after five minutes', async () => {
    localStorage.setItem(PASSKEY_KEY, JSON.stringify(PASSKEY))
    const api = fakeApi()
    const { result } = renderHook(() => useBalancePrivacyState(api))

    act(() => result.current.requestReveal())
    expect(api.verify).toHaveBeenCalledWith(PASSKEY.id)
    await settle()
    expect(result.current.hidden).toBe(false)
    expect(result.current.justRevealed).toBe(true)

    act(() => vi.advanceTimersByTime(REVEAL_MS - 1))
    expect(result.current.hidden).toBe(false)
    act(() => vi.advanceTimersByTime(1))
    expect(result.current.hidden).toBe(true)
  })

  it('hides when the app goes to the background', async () => {
    localStorage.setItem(PASSKEY_KEY, JSON.stringify(PASSKEY))
    const { result } = renderHook(() => useBalancePrivacyState(fakeApi()))
    act(() => result.current.requestReveal())
    await settle()
    expect(result.current.hidden).toBe(false)

    act(() => setVisibility('hidden'))
    expect(result.current.hidden).toBe(true)
  })

  it('hides on the open eye without asking', async () => {
    localStorage.setItem(PASSKEY_KEY, JSON.stringify(PASSKEY))
    const api = fakeApi()
    const { result } = renderHook(() => useBalancePrivacyState(api))
    act(() => result.current.requestReveal())
    await settle()
    act(() => result.current.hide())
    expect(result.current.hidden).toBe(true)
    expect(api.verify).toHaveBeenCalledTimes(1)
  })

  it('registers the passkey on the first reveal and keeps its id', async () => {
    const api = fakeApi()
    const { result } = renderHook(() => useBalancePrivacyState(api))
    act(() => result.current.requestReveal())
    expect(api.register).toHaveBeenCalled()
    expect(api.verify).not.toHaveBeenCalled()
    await settle()
    expect(result.current.hidden).toBe(false)
    expect(result.current.hasPasskey).toBe(true)
    expect(readPasskey()).toEqual(PASSKEY)
  })

  it('does nothing when Face ID is cancelled once', async () => {
    localStorage.setItem(PASSKEY_KEY, JSON.stringify(PASSKEY))
    const { result } = renderHook(() => useBalancePrivacyState(fakeApi({ verify: vi.fn(cancelled) })))
    act(() => result.current.requestReveal())
    await settle()
    expect(result.current.hidden).toBe(true)
    expect(result.current.fallback).toBeNull()
  })

  it('never reveals however many times Face ID is cancelled', async () => {
    localStorage.setItem(PASSKEY_KEY, JSON.stringify(PASSKEY))
    const verify = vi.fn(cancelled)
    const { result } = renderHook(() => useBalancePrivacyState(fakeApi({ verify })))
    for (let i = 0; i < 4; i++) {
      act(() => result.current.requestReveal())
      await settle()
    }
    expect(verify).toHaveBeenCalledTimes(4)
    expect(result.current.hidden).toBe(true)
    expect(result.current.fallback).toBeNull()
  })

  it('does not reveal on a cancelled first registration either', async () => {
    const register = vi.fn(async (): Promise<RegisterResult> => ({ ok: false, reason: 'cancelled' }))
    const { result } = renderHook(() => useBalancePrivacyState(fakeApi({ register })))
    act(() => result.current.requestReveal())
    await settle()
    expect(result.current.hidden).toBe(true)
    expect(result.current.fallback).toBeNull()
  })

  it('shows the reason when registering fails', async () => {
    const register = vi.fn(async (): Promise<RegisterResult> => ({ ok: false, reason: 'failed' }))
    const { result } = renderHook(() => useBalancePrivacyState(fakeApi({ register })))
    act(() => result.current.requestReveal())
    await settle()
    expect(result.current.hidden).toBe(true)
    expect(result.current.fallback).toBe('failed')
  })

  it('offers the fallback when the passkey fails', async () => {
    localStorage.setItem(PASSKEY_KEY, JSON.stringify(PASSKEY))
    const verify = vi.fn(async (): Promise<VerifyResult> => ({ ok: false, reason: 'failed' }))
    const { result } = renderHook(() => useBalancePrivacyState(fakeApi({ verify })))
    act(() => result.current.requestReveal())
    await settle()
    expect(result.current.fallback).toBe('missing')
  })

  it('sets up a new passkey from the fallback and then reveals', async () => {
    localStorage.setItem(PASSKEY_KEY, JSON.stringify(PASSKEY))
    const fresh = { id: 'Y3JlZC0y', userId: PASSKEY.userId }
    const api = fakeApi({
      verify: vi.fn(async (): Promise<VerifyResult> => ({ ok: false, reason: 'failed' })),
      register: vi.fn(async (): Promise<RegisterResult> => ({ ok: true, passkey: fresh })),
    })
    const { result } = renderHook(() => useBalancePrivacyState(api))
    act(() => result.current.requestReveal())
    await settle()
    act(() => result.current.setupPasskey())
    // The same user handle, so the device replaces the old passkey.
    expect(api.register).toHaveBeenCalledWith(PASSKEY.userId)
    await settle()
    expect(result.current.hidden).toBe(false)
    expect(readPasskey()).toEqual(fresh)
  })

  it('shows the balances and ignores the setting without WebAuthn', () => {
    const api = fakeApi({ available: vi.fn(() => false) })
    const { result } = renderHook(() => useBalancePrivacyState(api))
    expect(result.current.supported).toBe(false)
    expect(result.current.enabled).toBe(false)
    expect(result.current.hidden).toBe(false)
    act(() => result.current.setEnabled(true))
    expect(result.current.enabled).toBe(false)
    expect(api.register).not.toHaveBeenCalled()
    expect(localStorage.getItem(HIDE_BALANCES_KEY)).toBeNull()
  })

  it('registers when the setting is turned on', async () => {
    localStorage.setItem(HIDE_BALANCES_KEY, '0')
    const api = fakeApi()
    const { result } = renderHook(() => useBalancePrivacyState(api))
    act(() => result.current.setEnabled(true))
    expect(result.current.hidden).toBe(true)
    expect(api.register).toHaveBeenCalled()
    await settle()
    expect(result.current.hasPasskey).toBe(true)
    // Setting it up does not reveal.
    expect(result.current.hidden).toBe(true)
  })

  it('asks for Face ID to turn it off while covered', async () => {
    localStorage.setItem(PASSKEY_KEY, JSON.stringify(PASSKEY))
    const api = fakeApi()
    const { result } = renderHook(() => useBalancePrivacyState(api))
    act(() => result.current.setEnabled(false))
    expect(api.verify).toHaveBeenCalled()
    expect(result.current.enabled).toBe(true)
    await settle()
    expect(result.current.enabled).toBe(false)
    expect(localStorage.getItem(HIDE_BALANCES_KEY)).toBe('0')
  })

  it('turns off without asking while revealed', async () => {
    localStorage.setItem(PASSKEY_KEY, JSON.stringify(PASSKEY))
    const api = fakeApi()
    const { result } = renderHook(() => useBalancePrivacyState(api))
    act(() => result.current.requestReveal())
    await settle()
    act(() => result.current.setEnabled(false))
    expect(result.current.enabled).toBe(false)
    expect(api.verify).toHaveBeenCalledTimes(1)
  })

  it('forgets everything on sign out', () => {
    localStorage.setItem(PASSKEY_KEY, JSON.stringify(PASSKEY))
    localStorage.setItem(HIDE_BALANCES_KEY, '0')
    clearBalancePrivacy()
    expect(localStorage.getItem(PASSKEY_KEY)).toBeNull()
    expect(localStorage.getItem(HIDE_BALANCES_KEY)).toBeNull()
  })
})
