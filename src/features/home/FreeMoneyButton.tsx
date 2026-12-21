import { useState } from 'react'
import { useNavigate } from 'react-router'
import { GroupedSection } from '../../components/GroupedSection'
import { ListRow } from '../../components/ListRow'
import { Sheet } from '../../components/Sheet'
import { PrivateAmount } from '../privacy/PrivateAmount'
import { HIDDEN_AMOUNT } from '../privacy/balancePrivacy'
import { useBalancePrivacy } from '../privacy/privacyContext'
import { signedCents, type FreeMoney } from './freeMoney'

/**
 * "Dinero libre" beside the "Cuentas" heading; opens the breakdown. While
 * balances are covered it shows "$•••••" and a tap asks for Face ID first,
 * like the cards.
 */
export function FreeMoneyButton({ money }: { money: FreeMoney }) {
  const privacy = useBalancePrivacy()
  const [open, setOpen] = useState(false)
  const covered = privacy.enabled && privacy.hidden
  const amount = signedCents(money.totalCents)
  const tone = money.totalCents < 0 ? ' is-over' : ''

  return (
    <>
      <button
        type="button"
        className="free-money"
        aria-label={`Dinero libre, ${covered ? 'saldo oculto' : amount}, ver desglose`}
        disabled={privacy.busy}
        onClick={() => (covered ? privacy.requestReveal() : setOpen(true))}
      >
        <span className="free-money__label">Dinero libre</span>
        {covered ? (
          <span className="free-money__amount">{HIDDEN_AMOUNT}</span>
        ) : (
          <span className={`free-money__amount${tone}`}>{amount}</span>
        )}
      </button>
      <FreeMoneySheet money={money} open={open && !covered} onClose={() => setOpen(false)} />
    </>
  )
}

function FreeMoneySheet({
  money,
  open,
  onClose,
}: {
  money: FreeMoney
  open: boolean
  onClose: () => void
}) {
  const navigate = useNavigate()
  const money$ = (cents: number, plus = false) => (
    <PrivateAmount amount={signedCents(cents, plus)} />
  )

  return (
    <Sheet open={open} title="Dinero libre" onClose={onClose}>
      <div className="stack">
        {money.assets.length > 0 && (
          <GroupedSection title="Lo que tienes">
            {money.assets.map((line) => (
              <ListRow key={line.accountId} title={line.name} value={money$(line.cents, true)} />
            ))}
          </GroupedSection>
        )}
        {(money.cards.length > 0 || money.owedToPeopleCents > 0) && (
          <GroupedSection title="Lo que debes">
            {money.cards.map((line) => (
              <ListRow
                key={line.accountId}
                title={line.name}
                subtitle={line.cents > 0 ? 'A favor' : 'Por pagar'}
                value={money$(line.cents, true)}
              />
            ))}
            {money.owedToPeopleCents > 0 && (
              <ListRow
                title="Le debes a personas"
                value={money$(-money.owedToPeopleCents)}
                onClick={() => {
                  onClose()
                  navigate('/mas/personas')
                }}
                chevron
              />
            )}
          </GroupedSection>
        )}
        <GroupedSection>
          <ListRow
            title="Dinero libre"
            value={
              <span className={money.totalCents < 0 ? 'free-money__amount is-over' : undefined}>
                {money$(money.totalCents)}
              </span>
            }
            strongValue
          />
        </GroupedSection>
        <p className="muted">
          Lo que ya gastaste con tarjeta y lo que debes, restado de lo que tienes. Lo que te deben
          no cuenta hasta que te paguen.
        </p>
      </div>
    </Sheet>
  )
}
