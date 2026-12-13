import { QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AuthProvider } from './auth/AuthProvider'
import { useAuth } from './auth/authContext'
import { queryClient } from './lib/queryClient'
import { BudgetEditScreen } from './screens/BudgetEditScreen'
import { BudgetScreen } from './screens/BudgetScreen'
import { ChartsScreen } from './screens/ChartsScreen'
import { HomeScreen } from './screens/HomeScreen'
import { LoginScreen } from './screens/LoginScreen'
import { ReviewScreen } from './screens/ReviewScreen'
import { TabLayout } from './screens/TabLayout'
import { TransactionsScreen } from './screens/TransactionsScreen'
import { AccountFormScreen } from './screens/settings/AccountFormScreen'
import { AccountsScreen } from './screens/settings/AccountsScreen'
import { CategoriesScreen } from './screens/settings/CategoriesScreen'
import { SettingsScreen } from './screens/settings/SettingsScreen'

function AppContent() {
  const { session, loading } = useAuth()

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
        <Route path="movimientos" element={<TransactionsScreen />} />
        <Route path="por-revisar" element={<ReviewScreen />} />
        <Route path="presupuesto" element={<BudgetScreen />} />
        <Route path="graficas" element={<ChartsScreen />} />
      </Route>
      <Route path="presupuesto/editar" element={<BudgetEditScreen />} />
      <Route path="ajustes" element={<SettingsScreen />} />
      <Route path="ajustes/cuentas" element={<AccountsScreen />} />
      <Route path="ajustes/cuentas/:accountId" element={<AccountFormScreen />} />
      <Route path="ajustes/categorias" element={<CategoriesScreen />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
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
