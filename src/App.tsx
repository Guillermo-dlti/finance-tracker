import { QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { AuthProvider } from './auth/AuthProvider'
import { useAuth } from './auth/authContext'
import { queryClient } from './lib/queryClient'
import { useServiceWorkerNavigation } from './pwa/useServiceWorkerNavigation'
import { AccountDetailScreen } from './screens/AccountDetailScreen'
import { BudgetEditScreen } from './screens/BudgetEditScreen'
import { BudgetScreen } from './screens/BudgetScreen'
import { GmailEmailsScreen } from './screens/GmailEmailsScreen'
import { HomeScreen } from './screens/HomeScreen'
import { LoginScreen } from './screens/LoginScreen'
import { ReviewScreen } from './screens/ReviewScreen'
import { TabLayout } from './screens/TabLayout'
import { TransactionsScreen } from './screens/TransactionsScreen'
import { AccountFormScreen } from './screens/settings/AccountFormScreen'
import { AccountsScreen } from './screens/settings/AccountsScreen'
import { CategoriesScreen } from './screens/settings/CategoriesScreen'
import { MoreScreen } from './screens/settings/MoreScreen'
import { NotificationsScreen } from './screens/settings/NotificationsScreen'
import { PeopleScreen } from './screens/people/PeopleScreen'
import { PersonFormScreen } from './screens/people/PersonFormScreen'
import { PersonScreen } from './screens/people/PersonScreen'

function AppContent() {
  const { session, loading } = useAuth()
  useServiceWorkerNavigation()

  if (loading) {
    return <div className="loading">Cargando…</div>
  }
  if (!session) {
    return <LoginScreen />
  }

  return (
    <Routes>
      <Route element={<TabLayout />}>
        <Route index element={<HomeScreen />} />
        <Route path="por-revisar" element={<ReviewScreen />} />
        <Route path="cuentas/:accountId" element={<AccountDetailScreen />} />
        <Route path="movimientos" element={<TransactionsScreen />} />
        <Route path="presupuesto" element={<BudgetScreen />} />
        <Route path="presupuesto/editar" element={<BudgetEditScreen />} />
        <Route path="mas" element={<MoreScreen />} />
        <Route path="mas/correos" element={<GmailEmailsScreen />} />
        <Route path="mas/cuentas" element={<AccountsScreen />} />
        <Route path="mas/cuentas/:accountId" element={<AccountFormScreen />} />
        <Route path="mas/categorias" element={<CategoriesScreen />} />
        <Route path="mas/notificaciones" element={<NotificationsScreen />} />
        <Route path="mas/personas" element={<PeopleScreen />} />
        <Route path="mas/personas/nueva" element={<PersonFormScreen />} />
        <Route path="mas/personas/:personId" element={<PersonScreen />} />
        <Route path="mas/personas/:personId/editar" element={<PersonFormScreen />} />
      </Route>
      {/* Charts are now a segment of the Budget screen. */}
      <Route path="graficas" element={<Navigate to="/presupuesto?vista=graficas" replace />} />
      {/* "Ajustes" became the "Más" tab. */}
      <Route path="ajustes/*" element={<SettingsRedirect />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

/** /ajustes/… → /mas/…, keeping the rest of the path. */
export function SettingsRedirect() {
  const { pathname, search } = useLocation()
  return <Navigate to={pathname.replace(/^\/ajustes/, '/mas') + search} replace />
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
