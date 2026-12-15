import { Outlet } from 'react-router'
import { Icon } from '../components/Icon'
import { TabBar } from '../components/TabBar'
import { TransactionSheetProvider } from '../features/transactions/TransactionSheetProvider'
import { useTransactionSheet } from '../features/transactions/sheetContext'

export function TabLayout() {
  return (
    <TransactionSheetProvider>
      <div className="tab-layout">
        <Outlet />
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
