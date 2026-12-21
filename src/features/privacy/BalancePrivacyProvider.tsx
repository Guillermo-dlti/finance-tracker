import type { ReactNode } from 'react'
import { HoldButton } from '../../components/HoldButton'
import { Sheet } from '../../components/Sheet'
import { BalancePrivacyContext } from './privacyContext'
import {
  useBalancePrivacyState,
  type BalancePrivacyState,
  type FallbackReason,
} from './useBalancePrivacyState'
import type { PasskeyApi } from './webauthn'

const MESSAGES: Record<FallbackReason, string> = {
  unavailable: 'Face ID no está disponible en este navegador.',
  failed: 'No se pudo configurar Face ID.',
  missing:
    'Face ID no respondió. Si borraste la llave de acceso de Stack, vuelve a configurarla.',
}

/** "Ocultar saldos" for the whole app, and its fallback sheet. */
export function BalancePrivacyProvider({
  children,
  passkeys,
}: {
  children: ReactNode
  /** WebAuthn, swapped in tests. */
  passkeys?: PasskeyApi
}) {
  const privacy = useBalancePrivacyState(passkeys)
  return (
    <BalancePrivacyContext.Provider value={privacy}>
      {children}
      <Sheet
        open={privacy.fallback !== null}
        title="Mostrar saldos"
        onClose={privacy.dismissFallback}
      >
        {privacy.fallback && <RevealFallback privacy={privacy} reason={privacy.fallback} />}
      </Sheet>
    </BalancePrivacyContext.Provider>
  )
}

/** Why Face ID did not work, setting it up again, and hold to show. */
function RevealFallback({
  privacy,
  reason,
}: {
  privacy: BalancePrivacyState
  reason: FallbackReason
}) {
  return (
    <div className="form">
      <p className="privacy-fallback__message" role="alert">
        {MESSAGES[reason]}
      </p>
      <div className="quick-entry__actions">
        {reason !== 'unavailable' && (
          <button
            type="button"
            className="button button--secondary"
            disabled={privacy.busy}
            onClick={privacy.setupPasskey}
          >
            Configurar Face ID
          </button>
        )}
        <HoldButton
          label="Mostrar saldos"
          className="hold-button--accent"
          onConfirm={privacy.confirmWithHold}
        />
      </div>
      <p className="section__footer">
        Mantén presionado para mostrarlos sin Face ID. Se vuelven a ocultar a los 5 minutos o al
        salir de la app.
      </p>
    </div>
  )
}
