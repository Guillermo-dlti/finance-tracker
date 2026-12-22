import { useState } from 'react'
import { GroupedSection } from '../../components/GroupedSection'
import { LargeTitle } from '../../components/LargeTitle'
import { ListRow } from '../../components/ListRow'
import { SwitchRow } from '../../components/SwitchRow'
import { useAuth } from '../../auth/authContext'
import { usePersonBalances } from '../../data/people'
import { useBalancePrivacy } from '../../features/privacy/privacyContext'
import { useImportErrorCount, usePendingReviewCount } from '../../data/review'
import { formatCents } from '../../lib/money'
import { supabase } from '../../lib/supabase'

/** The "Más" tab: the Gmail inboxes, people, settings, room for later features and the session. */
export function MoreScreen() {
  const { session } = useAuth()
  const pendingCount = usePendingReviewCount().data ?? 0
  const emailErrorCount = useImportErrorCount().data ?? 0
  const balances = usePersonBalances().data ?? []
  const owedToMe = balances.reduce((sum, b) => sum + b.owed_to_me_cents, 0)
  const iOwe = balances.reduce((sum, b) => sum + b.i_owe_cents, 0)
  const [signingOut, setSigningOut] = useState(false)
  const privacy = useBalancePrivacy()

  async function handleSignOut() {
    setSigningOut(true)
    await supabase.auth.signOut()
    setSigningOut(false)
  }

  return (
    <main className="screen">
      <LargeTitle title="Más" />

      <GroupedSection title="Gmail">
        <ListRow
          title="Por revisar"
          to="/por-revisar"
          state={{ from: '/mas' }}
          badge={pendingCount}
          ariaLabel={pendingCount > 0 ? `Por revisar, ${pendingCount} pendientes` : undefined}
        />
        <ListRow
          title="Correos de Gmail"
          to="/mas/correos"
          badge={emailErrorCount}
          ariaLabel={
            emailErrorCount > 0
              ? `Correos de Gmail, ${emailErrorCount} no reconocidos`
              : undefined
          }
        />
      </GroupedSection>

      <GroupedSection title="Cuentas con personas">
        <ListRow
          title="Personas"
          to="/mas/personas"
          value={owedToMe > 0 ? `Te deben ${formatCents(owedToMe)}` : undefined}
          valueSub={iOwe > 0 ? `Le debes ${formatCents(iOwe)}` : undefined}
        />
      </GroupedSection>

      <GroupedSection title="Ajustes">
        <ListRow title="Cuentas" to="/mas/cuentas" />
        <ListRow title="Categorías" to="/mas/categorias" />
        <ListRow title="Presupuesto del mes" to="/presupuesto/editar" />
        <ListRow title="Notificaciones" to="/mas/notificaciones" />
        <ListRow title="Atajos de iPhone" to="/mas/atajos" />
        <SwitchRow
          title="Ocultar saldos"
          subtitle={
            !privacy.supported
              ? 'Este dispositivo no permite Face ID en la app'
              : privacy.enabled && !privacy.hasPasskey
              ? 'Configura Face ID la primera vez que los muestres'
              : 'Pide Face ID para ver los saldos de tus tarjetas'
          }
          checked={privacy.enabled}
          disabled={privacy.busy || !privacy.supported}
          onChange={privacy.setEnabled}
        />
      </GroupedSection>

      <GroupedSection title="Próximamente">
        <ListRow title={<span className="muted">Aquí aparecerán nuevas funciones</span>} />
      </GroupedSection>

      <GroupedSection title="Sesión">
        <ListRow title="Sesión iniciada como" subtitle={session?.user.email} />
        <button
          type="button"
          className="row row--action row--destructive"
          onClick={handleSignOut}
          disabled={signingOut}
        >
          <span className="row__title">{signingOut ? 'Cerrando sesión…' : 'Cerrar sesión'}</span>
        </button>
      </GroupedSection>
    </main>
  )
}
