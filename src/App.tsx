import { QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Routes } from 'react-router'
import { AuthProvider } from './auth/AuthProvider'
import { PullToRefresh } from './components/PullToRefresh'
import { useAuth } from './auth/authContext'
import { BalancePrivacyProvider } from './features/privacy/BalancePrivacyProvider'
import { queryClient } from './lib/queryClient'
import { useServiceWorkerNavigation } from './pwa/useServiceWorkerNavigation'
import { appRoutes } from './routes'
import { LoginScreen } from './screens/LoginScreen'

function AppContent() {
  const { session, loading } = useAuth()
  useServiceWorkerNavigation()

  if (loading) {
    return <div className="loading">Cargando…</div>
  }
  if (!session) {
    return (
      <div className="login-layout">
        <PullToRefresh refreshable={false}>
          <LoginScreen />
        </PullToRefresh>
      </div>
    )
  }

  // Inside the session: signing out unmounts it, so its state goes too.
  return (
    <BalancePrivacyProvider>
      <Routes>{appRoutes}</Routes>
    </BalancePrivacyProvider>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <AppContent />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  )
}
