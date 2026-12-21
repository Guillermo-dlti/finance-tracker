// "Ocultar saldos": a privacy curtain over the account balances, against
// glances, not real security. The balances still load as always; they are
// only covered on screen until Face ID (or the hold-to-show fallback) says so.

/** Revealed balances hide again after this long (ms). */
export const REVEAL_MS = 5 * 60_000

/** How long the blur-to-sharp reveal plays (ms). */
export const UNBLUR_MS = 250

/** "0" when turned off; anything else (or nothing yet) means on: on by default. */
export const HIDE_BALANCES_KEY = 'hideBalances'
/** The platform passkey used to reveal: its credential id and user handle. Not secret. */
export const PASSKEY_KEY = 'balancePasskey'

export interface StoredPasskey {
  /** Credential id, base64url. */
  id: string
  /** User handle, base64url: registering again with it replaces the old passkey. */
  userId: string
}

/** Shown as "$•••••" in place of the amount, at its size. */
export const HIDDEN_AMOUNT = '$•••••'

/** Whether balances revealed at `revealedAt` are still showing at `now`. */
export function isRevealed(revealedAt: number | null, now: number): boolean {
  return revealedAt !== null && now >= revealedAt && now - revealedAt < REVEAL_MS
}

/** Milliseconds until revealed balances hide again (0 when they already did). */
export function revealRemaining(revealedAt: number | null, now: number): number {
  return isRevealed(revealedAt, now) ? REVEAL_MS - (now - revealedAt!) : 0
}

/** Two cancels in a row: probably not a cancel but a passkey that is gone. */
export const CANCELS_BEFORE_HELP = 2

export function readHideBalances(): boolean {
  try {
    return localStorage.getItem(HIDE_BALANCES_KEY) !== '0'
  } catch {
    return true
  }
}

export function writeHideBalances(on: boolean) {
  try {
    localStorage.setItem(HIDE_BALANCES_KEY, on ? '1' : '0')
  } catch {
    // Private mode: it lasts until the app closes.
  }
}

export function readPasskey(): StoredPasskey | null {
  try {
    const raw = localStorage.getItem(PASSKEY_KEY)
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<StoredPasskey>
    return typeof value.id === 'string' && typeof value.userId === 'string'
      ? { id: value.id, userId: value.userId }
      : null
  } catch {
    return null
  }
}

export function writePasskey(passkey: StoredPasskey | null) {
  try {
    if (passkey) localStorage.setItem(PASSKEY_KEY, JSON.stringify(passkey))
    else localStorage.removeItem(PASSKEY_KEY)
  } catch {
    // Private mode: Face ID is set up again next time.
  }
}

/** Sign out: forget the passkey id and the setting. */
export function clearBalancePrivacy() {
  try {
    localStorage.removeItem(PASSKEY_KEY)
    localStorage.removeItem(HIDE_BALANCES_KEY)
  } catch {
    // Nothing stored.
  }
}
