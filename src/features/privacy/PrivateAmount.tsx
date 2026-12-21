import type { MouseEvent } from 'react'
import { Icon } from '../../components/Icon'
import { HIDDEN_AMOUNT } from './balancePrivacy'
import { useBalancePrivacy } from './privacyContext'

/**
 * A balance under "Ocultar saldos": the amount, or "$•••••" in its place and
 * style while covered. Tapping the covered amount asks for Face ID; with
 * `eye`, the eye beside it does too (and hides again when open). Every
 * PrivateAmount shares one state, so they reveal and hide together.
 */
export function PrivateAmount({
  amount,
  className,
  eye = false,
}: {
  amount: string
  /** The amount's own style (e.g. the card's 30 px balance). */
  className?: string
  eye?: boolean
}) {
  const privacy = useBalancePrivacy()
  if (!privacy.enabled) return <span className={className}>{amount}</span>

  // Inside the carousel the card itself listens for taps.
  const own = (action: () => void) => (e: MouseEvent) => {
    e.stopPropagation()
    action()
  }
  const cls = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ')

  const value = privacy.hidden ? (
    <button
      type="button"
      className={cls(className, 'private-amount__hidden', 'private-amount__control')}
      aria-label="Saldo oculto"
      // With an eye, the eye is the keyboard's way in; one stop is enough.
      tabIndex={eye ? -1 : undefined}
      disabled={privacy.busy}
      onClick={own(privacy.requestReveal)}
    >
      {HIDDEN_AMOUNT}
    </button>
  ) : (
    <span className={cls(className, privacy.justRevealed && 'private-amount--unblur')}>{amount}</span>
  )
  if (!eye) return value

  return (
    <span className="private-amount">
      {value}
      <button
        type="button"
        className="private-amount__eye private-amount__control"
        aria-label={privacy.hidden ? 'Mostrar saldos' : 'Ocultar saldos'}
        disabled={privacy.busy}
        onClick={own(privacy.hidden ? privacy.requestReveal : privacy.hide)}
      >
        <Icon name={privacy.hidden ? 'eyeOff' : 'eye'} size={20} />
      </button>
    </span>
  )
}
