import { dbErrorMessage } from '../lib/dbErrors'
import { Skeleton, type SkeletonShape } from './Skeleton'

/**
 * Loading / error placeholder for screens that depend on queries. While
 * loading it shows a skeleton in the shape of the content (`skeleton`).
 */
export function QueryState({
  error,
  onRetry,
  skeleton = 'rows',
}: {
  error: unknown
  onRetry?: () => void
  skeleton?: SkeletonShape
}) {
  if (!error) {
    return (
      <div className="query-loading" role="status">
        <span className="visually-hidden">Cargando…</span>
        <Skeleton shape={skeleton} />
      </div>
    )
  }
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
