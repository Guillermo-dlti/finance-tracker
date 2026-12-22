import { Navigate, Route } from 'react-router'
import { AccountDetailScreen } from './screens/AccountDetailScreen'
import { BudgetEditScreen } from './screens/BudgetEditScreen'
import { BudgetScreen } from './screens/BudgetScreen'
import { GmailEmailsScreen } from './screens/GmailEmailsScreen'
import { HomeScreen } from './screens/HomeScreen'
import { ReviewScreen } from './screens/ReviewScreen'
import { SettingsRedirect } from './screens/SettingsRedirect'
import { TabLayout } from './screens/TabLayout'
import { TransactionsScreen } from './screens/TransactionsScreen'
import { AccountFormScreen } from './screens/settings/AccountFormScreen'
import { AccountsScreen } from './screens/settings/AccountsScreen'
import { CategoriesScreen } from './screens/settings/CategoriesScreen'
import { MoreScreen } from './screens/settings/MoreScreen'
import { NotificationsScreen } from './screens/settings/NotificationsScreen'
import { ShortcutsScreen } from './screens/settings/ShortcutsScreen'
import { PeopleScreen } from './screens/people/PeopleScreen'
import { PersonFormScreen } from './screens/people/PersonFormScreen'
import { PersonScreen } from './screens/people/PersonScreen'

/**
 * Every screen is a child of TabLayout, whose PullToRefresh gives it the
 * elastic bounce at the top and the bottom (routes.test.tsx checks it).
 */
export const appRoutes = (
  <>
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
      <Route path="mas/atajos" element={<ShortcutsScreen />} />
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
  </>
)
