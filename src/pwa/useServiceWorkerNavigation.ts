import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { isNavigateMessage, notificationTarget } from './notificationTarget'

/**
 * Follows the route the service worker sends when a notification is tapped
 * while the app is already open, without reloading it.
 */
export function useServiceWorkerNavigation(): void {
  const navigate = useNavigate()
  useEffect(() => {
    const container = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined
    if (!container) return
    const onMessage = (event: MessageEvent) => {
      if (isNavigateMessage(event.data)) navigate(notificationTarget(event.data.url))
    }
    container.addEventListener('message', onMessage)
    return () => container.removeEventListener('message', onMessage)
  }, [navigate])
}
