import { Navigate, useLocation } from 'react-router'

/** /ajustes/… → /mas/…, keeping the rest of the path. */
export function SettingsRedirect() {
  const { pathname, search } = useLocation()
  return <Navigate to={pathname.replace(/^\/ajustes/, '/mas') + search} replace />
}
