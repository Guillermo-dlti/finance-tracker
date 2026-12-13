import { dbErrorMessage } from '../lib/dbErrors'

/** Loading / error placeholder for screens that depend on queries. */
export function QueryState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  if (!error) return <p className="muted">Cargando…</p>
  return (
    <div className="alert" role="alert">
      <p>{dbErrorMessage(error)}</p>
      {onRetry && (
        <button type="button" className="button button--link" onClick={onRetry}>
          Reintentar
        </button>
      )}
    </div>
  )
}
