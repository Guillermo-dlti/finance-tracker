import { useState } from 'react'
import { GroupedSection } from '../../components/GroupedSection'
import { ListRow } from '../../components/ListRow'
import { useAuth } from '../../auth/authContext'
import { supabase } from '../../lib/supabase'

export function SettingsScreen() {
  const { session } = useAuth()
  const [signingOut, setSigningOut] = useState(false)

  async function handleSignOut() {
    setSigningOut(true)
    await supabase.auth.signOut()
    setSigningOut(false)
  }

  return (
    <main className="screen">
      <h1 className="large-title">Ajustes</h1>

      <GroupedSection as="div">
        <ListRow title="Cuentas" to="/ajustes/cuentas" />
        <ListRow title="Categorías" to="/ajustes/categorias" />
        <ListRow title="Presupuesto del mes" to="/presupuesto/editar" />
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
