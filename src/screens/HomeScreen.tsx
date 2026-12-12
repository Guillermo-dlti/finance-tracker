import { useState } from 'react'
import { useAuth } from '../auth/authContext'
import { supabase } from '../lib/supabase'

// Phase 0 placeholder: confirms the session works. Real screens come in Phase 1.
export function HomeScreen() {
  const { session } = useAuth()
  const [signingOut, setSigningOut] = useState(false)

  async function handleSignOut() {
    setSigningOut(true)
    await supabase.auth.signOut()
    setSigningOut(false)
  }

  return (
    <main className="screen screen--center">
      <header className="screen__header">
        <h1 className="screen__title">Finanzas</h1>
        <p className="screen__subtitle">
          Sesión iniciada como {session?.user.email}
        </p>
      </header>

      <button
        className="button button--secondary"
        type="button"
        onClick={handleSignOut}
        disabled={signingOut}
      >
        {signingOut ? 'Cerrando sesión…' : 'Cerrar sesión'}
      </button>
    </main>
  )
}
