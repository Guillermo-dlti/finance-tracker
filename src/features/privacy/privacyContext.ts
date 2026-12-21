import { createContext, useContext } from 'react'
import type { BalancePrivacyState } from './useBalancePrivacyState'

const noop = () => {}

/** Outside the provider (tests, the login screen) balances simply show. */
const SHOWING: BalancePrivacyState = {
  enabled: false,
  hidden: false,
  justRevealed: false,
  hasPasskey: false,
  busy: false,
  fallback: null,
  requestReveal: noop,
  hide: noop,
  setEnabled: noop,
  setupPasskey: noop,
  confirmWithHold: noop,
  dismissFallback: noop,
}

export const BalancePrivacyContext = createContext<BalancePrivacyState>(SHOWING)

export function useBalancePrivacy(): BalancePrivacyState {
  return useContext(BalancePrivacyContext)
}
