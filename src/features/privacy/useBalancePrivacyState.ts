import { useCallback, useEffect, useRef, useState } from 'react'
import {
  CANCELS_BEFORE_HELP,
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
 * Why Face ID cannot reveal, shown with the hold-to-show fallback:
 * - unavailable: no WebAuthn here (an old iOS, a browser without passkeys).
 * - failed: setting up the passkey failed.
 * - missing: the passkey did not answer (deleted, or Face ID cancelled twice).
 */
export type FallbackReason = 'unavailable' | 'failed' | 'missing'

/** What a successful check does: show the balances, or turn the setting off. */
type Action = 'reveal' | 'disable'

export interface BalancePrivacyState {
  /** The "Ocultar saldos" setting. */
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
  /** The fallback's hold-to-show button finished. */
  confirmWithHold: () => void
  dismissFallback: () => void
}

/**
 * State of "Ocultar saldos": covered or revealed, and when to cover again
 * (5 minutes, or the app going to the background). Revealing asks the
 * passkey; the first time there is none, registering it is the check.
 */
export function useBalancePrivacyState(api: PasskeyApi = webAuthnPasskeys): BalancePrivacyState {
  const [enabled, setEnabledState] = useState(readHideBalances)
  const [passkey, setPasskey] = useState<StoredPasskey | null>(readPasskey)
  const [revealedAt, setRevealedAt] = useState<number | null>(null)
  const [justRevealed, setJustRevealed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [fallback, setFallback] = useState<FallbackReason | null>(null)
  const pending = useRef<Action>('reveal')
  const inFlight = useRef(false)
  const cancels = useRef(0)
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
    cancels.current = 0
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
      if (!api.available()) {
        setFallback('unavailable')
        return
      }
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
        if (result.reason === 'cancelled') {
          // A cancel does nothing, but a deleted passkey looks the same: after
          // two in a row, offer to set it up again or hold to show.
          cancels.current += 1
          if (cancels.current >= CANCELS_BEFORE_HELP) setFallback('missing')
          return
        }
        setFallback('missing')
      })
    },
    [api, passkey, run, savePasskey, succeed],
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
      if (on) {
        writeHideBalances(true)
        setEnabledState(true)
        setRevealedAt(null)
        cancels.current = 0
        // Set up Face ID now, while the switch is in hand. If it is cancelled
        // or fails, the first tap on the eye tries again.
        if (!passkey && api.available() && !inFlight.current) {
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
    [api, authenticate, hidden, passkey, run, savePasskey],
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
    confirmWithHold: succeed,
    dismissFallback,
  }
}
