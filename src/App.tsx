import { AuthProvider } from './auth/AuthProvider'
import { useAuth } from './auth/authContext'
import { HomeScreen } from './screens/HomeScreen'
import { LoginScreen } from './screens/LoginScreen'

function AppContent() {
  const { session, loading } = useAuth()

  if (loading) {
    return <div className="loading">Cargando…</div>
  }

  return session ? <HomeScreen /> : <LoginScreen />
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  )
}
