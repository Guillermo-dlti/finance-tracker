import { useEffect, useLayoutEffect } from 'react'
import { Outlet, useLocation } from 'react-router'
import { Icon } from '../components/Icon'
import { PullToRefresh } from '../components/PullToRefresh'
import { TabBar } from '../components/TabBar'
import { routeCommitted } from '../lib/viewTransition'
import { syncPushSubscription } from '../data/notifications'
import { TransactionSheetProvider } from '../features/transactions/TransactionSheetProvider'
import { UndoDeleteProvider } from '../features/transactions/UndoDelete'
import { useTransactionSheet } from '../features/transactions/sheetContext'

/**
 * Every screen stretches at the top and the bottom (PullToRefresh); the tab
 * screens also reload when pulled down from the top.
 */
const REFRESHABLE = ['/', '/movimientos', '/presupuesto', '/mas']

export function TabLayout() {
  const { pathname, key } = useLocation()

  // A view transition waits for the new screen (lib/viewTransition.ts).
  useLayoutEffect(() => {
    routeCommitted()
  }, [key])

  // Keeps this device's push subscription saved (docs/notificaciones.md).
  useEffect(() => {
    syncPushSubscription().catch((error: unknown) => console.error('push sync failed', error))
  }, [])

  return (
    <TransactionSheetProvider>
      <UndoDeleteProvider>
        <div className="tab-layout">
          <PullToRefresh refreshable={REFRESHABLE.includes(pathname)}>
            <Outlet />
          </PullToRefresh>
        </div>
        <TabBar />
        <AddButton />
      </UndoDeleteProvider>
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
