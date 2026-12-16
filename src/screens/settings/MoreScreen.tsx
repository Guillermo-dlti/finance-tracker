import { useState } from 'react'
import { GroupedSection } from '../../components/GroupedSection'
import { LargeTitle } from '../../components/LargeTitle'
import { ListRow } from '../../components/ListRow'
import { useAuth } from '../../auth/authContext'
import { useImportErrorCount, usePendingReviewCount } from '../../data/review'
import { supabase } from '../../lib/supabase'

/** The "Más" tab: the Gmail inboxes, settings, room for later features and the session. */
export function MoreScreen() {
  const { session } = useAuth()
  const pendingCount = usePendingReviewCount().data ?? 0
  const emailErrorCount = useImportErrorCount().data ?? 0
  const [signingOut, setSigningOut] = useState(false)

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

      <GroupedSection title="Ajustes">
        <ListRow title="Cuentas" to="/mas/cuentas" />
        <ListRow title="Categorías" to="/mas/categorias" />
        <ListRow title="Presupuesto del mes" to="/presupuesto/editar" />
        <ListRow title="Notificaciones" to="/mas/notificaciones" />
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
