import { Outlet, useLocation } from 'react-router'
import { Icon } from '../components/Icon'
import { PullToRefresh } from '../components/PullToRefresh'
import { TabBar } from '../components/TabBar'
import { TransactionSheetProvider } from '../features/transactions/TransactionSheetProvider'
import { useTransactionSheet } from '../features/transactions/sheetContext'

/** The tab screens reload when pulled down from the top. */
const REFRESHABLE = ['/', '/movimientos', '/presupuesto', '/mas']

export function TabLayout() {
  const { pathname } = useLocation()
  return (
    <TransactionSheetProvider>
      <div className="tab-layout">
        <PullToRefresh enabled={REFRESHABLE.includes(pathname)}>
          <Outlet />
        </PullToRefresh>
      </div>
      <TabBar />
      <AddButton />
    </TransactionSheetProvider>
  )
}

function AddButton() {
  const { openTransactionSheet } = useTransactionSheet()
  return (
    <button
      type="button"
      className="fab"
      aria-label="Registrar movimiento"
      onClick={() => openTransactionSheet()}
    >
      <Icon name="plus" size={26} strokeWidth={2.2} />
    </button>
  )
}
