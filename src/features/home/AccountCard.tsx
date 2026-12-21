import type { MouseEvent } from 'react'
import { Icon } from '../../components/Icon'
import type { Account } from '../../lib/types'
import { HIDDEN_AMOUNT } from '../privacy/balancePrivacy'
import { useBalancePrivacy } from '../privacy/privacyContext'
import { cardText } from './homeText'

/** The Stack symbol: three stacked cards (public/icon.svg, without its background). */
export function StackLogo({ size = 27 }: { size?: number }) {
  return (
    <svg
      className="account-card__logo"
      viewBox="20 24 60 52"
      width={size}
      height={Math.round((size * 52) / 60)}
      aria-hidden="true"
    >
      <rect x="20" y="24" width="60" height="40" rx="9" fill="var(--card-logo-1)" />
      <rect x="20" y="35" width="60" height="40" rx="9" fill="var(--card-logo-2)" />
      <rect x="20" y="46" width="60" height="30" rx="9" fill="var(--card-logo-3)" />
    </svg>
  )
}

/**
 * Face of an account as a physical card: type, balance, name and ending.
 * Colors come from its type (--card-* tokens); no bank branding.
 */
export function AccountCard({
  account,
  balance,
}: {
  account: Pick<Account, 'type' | 'name' | 'last_four'>
  balance: number | undefined
}) {
  const text = cardText(account, balance)
  return (
    <span className={`account-card account-card--${account.type}`}>
      {/* The light on the plastic; the carousel slides it with the card's offset. */}
      <span className="account-card__shine" aria-hidden="true" />
      <span className="account-card__top">
        <StackLogo />
        <span className="account-card__kind">{text.kind}</span>
      </span>
      <span className="account-card__balance">
        <span className="account-card__label">{text.label}</span>
        <BalanceAmount amount={text.amount} />
      </span>
      <span className="account-card__bottom">
        <span className="account-card__name">{account.name}</span>
        {text.lastFour && <span className="account-card__ending">· {text.lastFour}</span>}
      </span>
    </span>
  )
}

/**
 * The balance, or "$•••••" at the same size while "Ocultar saldos" covers it,
 * with the eye beside it. The eye and the covered amount are buttons of their
 * own: their tap asks for Face ID (or hides again) and never opens the card.
 */
function BalanceAmount({ amount }: { amount: string }) {
  const privacy = useBalancePrivacy()
  if (!privacy.enabled) return <span className="account-card__amount">{amount}</span>

  // Inside the carousel the card itself listens for taps.
  const own = (action: () => void) => (e: MouseEvent) => {
    e.stopPropagation()
    action()
  }
  return (
    <span className="account-card__amount-row">
      {privacy.hidden ? (
        <button
          type="button"
          className="account-card__amount account-card__amount--hidden account-card__privacy"
          aria-label="Saldo oculto"
          // The eye is the keyboard's way in; one stop is enough.
          tabIndex={-1}
          disabled={privacy.busy}
          onClick={own(privacy.requestReveal)}
        >
          {HIDDEN_AMOUNT}
        </button>
      ) : (
        <span
          className={`account-card__amount${privacy.justRevealed ? ' account-card__amount--unblur' : ''}`}
        >
          {amount}
        </span>
      )}
      <button
        type="button"
        className="account-card__eye account-card__privacy"
        aria-label={privacy.hidden ? 'Mostrar saldos' : 'Ocultar saldos'}
        disabled={privacy.busy}
        onClick={own(privacy.hidden ? privacy.requestReveal : privacy.hide)}
      >
        <Icon name={privacy.hidden ? 'eyeOff' : 'eye'} size={20} />
      </button>
    </span>
  )
}

/** Dashed last card of the carousel. */
export function AddAccountCard() {
  return (
    <span className="account-card account-card--add">
      <Icon name="plus" size={26} strokeWidth={2} />
      <span>Agregar cuenta</span>
    </span>
  )
}
