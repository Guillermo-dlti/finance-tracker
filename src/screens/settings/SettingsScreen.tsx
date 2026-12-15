import { useState } from 'react'
import { Link } from 'react-router'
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

      <ul className="menu">
        <li>
          <Link to="/ajustes/cuentas" className="menu__item">
            <span>Cuentas</span>
            <span aria-hidden="true">›</span>
          </Link>
        </li>
        <li>
          <Link to="/ajustes/categorias" className="menu__item">
            <span>Categorías</span>
            <span aria-hidden="true">›</span>
          </Link>
        </li>
        <li>
          <Link to="/por-revisar" className="menu__item">
            <span>Correos de Gmail</span>
            <span aria-hidden="true">›</span>
          </Link>
        </li>
      </ul>

      <section className="card">
        <p className="muted">Sesión iniciada como {session?.user.email}</p>
        <button
          className="button button--secondary"
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
        >
          {signingOut ? 'Cerrando sesión…' : 'Cerrar sesión'}
        </button>
      </section>
    </main>
  )
}
