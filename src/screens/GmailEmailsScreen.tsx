import { BackHeader } from '../components/BackHeader'
import { GroupedSection, TitledSection } from '../components/GroupedSection'
import { HoldButton } from '../components/HoldButton'
import { ListRow } from '../components/ListRow'
import { QueryState } from '../components/QueryState'
import { SwipeRow } from '../components/SwipeRow'
import {
  useIgnoredEmails,
  useImportErrors,
  useResolveImportError,
  type ImportError,
} from '../data/review'
import { ImportErrorItem } from '../features/review/ImportErrorItem'
import { useUndoDelete, useVisibleTransactions } from '../features/transactions/undoContext'

/**
 * Santander emails that did not become a transaction to review: the ones the
 * reader could not read (to capture by hand or fix the reader) and the ones
 * logged as ignored.
 */
export function GmailEmailsScreen() {
  const errors = useImportErrors()
  const { deleteEmailsWithUndo } = useUndoDelete()
  const errorItems = useVisibleTransactions(errors.data ?? [])

  return (
    <main className="screen">
      <BackHeader title="Correos de Gmail" backTo="/mas" backLabel="Más" />

      {errors.isPending || errors.error ? (
        <QueryState error={errors.error} onRetry={() => errors.refetch()} />
      ) : errorItems.length > 0 ? (
        <TitledSection title={`No reconocidos · ${errorItems.length}`}>
          <ul className="review-list">
            {errorItems.map((item) => (
              <ErrorItem key={item.id} item={item} />
            ))}
          </ul>
          <div className="bulk-delete">
            <HoldButton
              label={`Borrar todos (${errorItems.length})`}
              onConfirm={() => deleteEmailsWithUndo(errorItems.map((item) => item.id))}
            />
          </div>
          <p className="section__footer">
            Captúralos a mano o copia el texto para corregir el lector. Antes de guardarlo como
            ejemplo de prueba, cambia los datos reales por inventados.
          </p>
        </TitledSection>
      ) : (
        <GroupedSection
          padded
          footer="Aquí aparecen los correos de Santander que el lector no pudo leer."
        >
          <p className="review-empty">Ningún correo sin reconocer</p>
        </GroupedSection>
      )}

      <IgnoredEmails />
    </main>
  )
}

function ErrorItem({ item }: { item: ImportError }) {
  const resolve = useResolveImportError()
  const { deleteEmailsWithUndo } = useUndoDelete()
  return (
    <SwipeRow
      className="swipe-row--page"
      trailing={{ label: 'Borrar', tone: 'danger', onAction: () => deleteEmailsWithUndo([item.id]) }}
    >
      <ImportErrorItem item={item} busy={resolve.isPending} onResolve={() => resolve.mutate(item.id)} />
    </SwipeRow>
  )
}

const receivedFormatter = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' })

/**
 * Santander emails that are not transactions (promotions, notices), logged
 * as ignored. Collapsed: it is only there to check nothing important was
 * ignored.
 */
function IgnoredEmails() {
  const ignored = useIgnoredEmails()
  const { deleteEmailsWithUndo } = useUndoDelete()
  const list = useVisibleTransactions(ignored.data ?? [])
  if (ignored.error) return <QueryState error={ignored.error} onRetry={() => ignored.refetch()} />
  if (list.length === 0) return null

  return (
    <details className="ignored-emails">
      <summary className="ignored-emails__summary">
        Ver correos ignorados ({list.length}
        {list.length >= 50 ? '+' : ''})
      </summary>
      <GroupedSection
        as="ul"
        footer="Correos de Santander que no son movimientos (promociones, avisos). Si alguno sí era un movimiento, captúralo a mano."
      >
        {list.map((item) => (
          <SwipeRow
            key={item.id}
            trailing={{ label: 'Borrar', tone: 'danger', onAction: () => deleteEmailsWithUndo([item.id]) }}
          >
            <ListRow
              title={item.subject || '(sin asunto)'}
              value={receivedFormatter.format(new Date(item.received_at ?? item.created_at))}
              valueClassName="row__value--muted"
            />
          </SwipeRow>
        ))}
      </GroupedSection>
      <div className="bulk-delete">
        <HoldButton
          label={`Borrar todos (${list.length})`}
          onConfirm={() => deleteEmailsWithUndo(list.map((item) => item.id))}
        />
      </div>
    </details>
  )
}
