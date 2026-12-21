import { useCallback, useEffect, useRef, useState } from 'react'
import {
  UNBLUR_MS,
  readHideBalances,
  readPasskey,
  revealRemaining,
  writeHideBalances,
  writePasskey,
  type StoredPasskey,
} from './balancePrivacy'
import { webAuthnPasskeys, type PasskeyApi } from './webauthn'

/**
 * Why Face ID cannot reveal, shown with only "Configurar Face ID" (there is no
 * way to show the balances without Face ID):
 * - failed: setting up the passkey failed.
 * - missing: the passkey answered with an error other than a cancel.
 */
export type FallbackReason = 'failed' | 'missing'

/** What a successful check does: show the balances, or turn the setting off. */
type Action = 'reveal' | 'disable'

export interface BalancePrivacyState {
  /** This device can do Face ID with WebAuthn. Without it nothing is ever covered. */
  supported: boolean
  /** The "Ocultar saldos" setting (always off when not supported). */
  enabled: boolean
  /** The balances are covered right now. */
  hidden: boolean
  /** The balances were just revealed: cards play the blur-to-sharp. */
  justRevealed: boolean
  hasPasskey: boolean
  /** Face ID is up. */
  busy: boolean
  fallback: FallbackReason | null
  /** The eye or a hidden balance was tapped: Face ID, then reveal. */
  requestReveal: () => void
  /** The open eye was tapped: cover them again, without asking. */
  hide: () => void
  /** The switch in Más. Turning it off while covered asks for Face ID first. */
  setEnabled: (on: boolean) => void
  /** "Configurar Face ID" in the fallback sheet: a new passkey, then the pending action. */
  setupPasskey: () => void
  dismissFallback: () => void
}

/**
 * State of "Ocultar saldos": covered or revealed, and when to cover again
 * (5 minutes, or the app going to the background). Revealing asks the
 * passkey; the first time there is none, registering it is the check.
 */
export function useBalancePrivacyState(api: PasskeyApi = webAuthnPasskeys): BalancePrivacyState {
  // Without WebAuthn there is no way to ask for Face ID, so nothing is covered.
  const [supported] = useState(() => api.available())
  const [wanted, setEnabledState] = useState(readHideBalances)
  const enabled = wanted && supported
  const [passkey, setPasskey] = useState<StoredPasskey | null>(readPasskey)
  const [revealedAt, setRevealedAt] = useState<number | null>(null)
  const [justRevealed, setJustRevealed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [fallback, setFallback] = useState<FallbackReason | null>(null)
  const pending = useRef<Action>('reveal')
  const inFlight = useRef(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const hidden = enabled && revealedAt === null

  // Covered again after 5 minutes...
  useEffect(() => {
    if (revealedAt === null) return
    const timer = window.setTimeout(
      () => setRevealedAt(null),
      revealRemaining(revealedAt, Date.now()),
    )
    return () => window.clearTimeout(timer)
  }, [revealedAt])

  // ...or as soon as the app leaves the screen.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') setRevealedAt(null)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  useEffect(() => {
    if (!justRevealed) return
    const timer = window.setTimeout(() => setJustRevealed(false), UNBLUR_MS)
    return () => window.clearTimeout(timer)
  }, [justRevealed])

  const savePasskey = useCallback((next: StoredPasskey) => {
    writePasskey(next)
    setPasskey(next)
  }, [])

  const succeed = useCallback(() => {
    setFallback(null)
    if (pending.current === 'disable') {
      writeHideBalances(false)
      setEnabledState(false)
      setRevealedAt(null)
    } else {
      setRevealedAt(Date.now())
      setJustRevealed(true)
    }
  }, [])

  /** Runs a WebAuthn call and settles busy when it ends. */
  const run = useCallback(<T,>(call: Promise<T>, then: (result: T) => void) => {
    inFlight.current = true
    setBusy(true)
    call.then((result) => {
      inFlight.current = false
      if (!mounted.current) return
      setBusy(false)
      then(result)
    })
  }, [])

  // Called straight from a tap: Safari only shows Face ID inside the gesture.
  const authenticate = useCallback(
    (action: Action) => {
      if (inFlight.current) return
      pending.current = action
      if (!supported) return
      const stored = passkey
      if (!stored) {
        // First time: registering asks for Face ID, so it is the check too.
        run(api.register(), (result) => {
          if (result.ok) {
            savePasskey(result.passkey)
            succeed()
          } else if (result.reason === 'failed') setFallback('failed')
          // Cancelled: nothing happens.
        })
        return
      }
      run(api.verify(stored.id), (result) => {
        if (result.ok) return succeed()
        // A cancel never reveals and changes nothing; only a real error offers
        // to set Face ID up again.
        if (result.reason === 'failed') setFallback('missing')
      })
    },
    [passkey, run, savePasskey, succeed, supported, api],
  )

  const requestReveal = useCallback(() => {
    if (hidden) authenticate('reveal')
  }, [authenticate, hidden])

  const hide = useCallback(() => {
    setRevealedAt(null)
    setJustRevealed(false)
  }, [])

  const setEnabled = useCallback(
    (on: boolean) => {
      if (!supported) return
      if (on) {
        writeHideBalances(true)
        setEnabledState(true)
        setRevealedAt(null)
        // Set up Face ID now, while the switch is in hand. If it is cancelled
        // or fails, the first tap on the eye tries again.
        if (!passkey && !inFlight.current) {
          run(api.register(), (result) => {
            if (result.ok) savePasskey(result.passkey)
          })
        }
        return
      }
      if (!hidden) {
        writeHideBalances(false)
        setEnabledState(false)
        setRevealedAt(null)
        return
      }
      authenticate('disable')
    },
    [api, authenticate, hidden, passkey, run, savePasskey, supported],
  )

  const setupPasskey = useCallback(() => {
    if (inFlight.current) return
    run(api.register(passkey?.userId), (result) => {
      if (result.ok) {
        savePasskey(result.passkey)
        succeed()
      } else if (result.reason === 'failed') setFallback('failed')
    })
  }, [api, passkey, run, savePasskey, succeed])

  const dismissFallback = useCallback(() => setFallback(null), [])

  return {
    supported,
    enabled,
    hidden,
    justRevealed,
    hasPasskey: passkey !== null,
    busy,
    fallback,
    requestReveal,
    hide,
    setEnabled,
    setupPasskey,
    dismissFallback,
  }
}
