import { BackHeader } from '../components/BackHeader'
import { QueryState } from '../components/QueryState'
import { useLookups } from '../data/lookups'
import {
  useConfirmReview,
  useDiscardReview,
  useIgnoredEmails,
  useImportErrors,
  usePendingReview,
  useResolveImportError,
  type ImportError,
} from '../data/review'
import { useAccountTransactionsSince } from '../data/transactions'
import { ImportErrorItem } from '../features/review/ImportErrorItem'
import { ReviewCard } from '../features/review/ReviewCard'
import {
  isCardPaymentWithoutAmount,
  paidPeriod,
  suggestedPaymentCents,
} from '../features/review/cardPayment'
import { formatShortDate } from '../lib/dates'
import { dbErrorMessage } from '../lib/dbErrors'
import type { Account, Category, ReviewTransaction, Transaction } from '../lib/types'

export function ReviewScreen() {
  const { categories, accountsById } = useLookups()
  const pending = usePendingReview()
  const errors = useImportErrors()

  const items = pending.data?.items ?? []
  const errorItems = errors.data ?? []
  const loaded = !pending.isPending && !errors.isPending

  return (
    <main className="screen">
      <BackHeader title="Por revisar" backTo="/" backLabel="Inicio" />

      {pending.isPending || pending.error ? (
        <QueryState error={pending.error} onRetry={() => pending.refetch()} />
      ) : (
        items.length > 0 && (
          <section aria-labelledby="review-pending-title">
            <h2 id="review-pending-title" className="section-title">
              Importados de Gmail ({items.length})
            </h2>
            <ul className="review-list">
              {items.map((t) => (
                <ReviewItem
                  key={t.id}
                  transaction={t}
                  accountsById={accountsById}
                  categories={categories.data ?? []}
                  duplicate={
                    t.possible_duplicate_of
                      ? pending.data.duplicates.get(t.possible_duplicate_of)
                      : undefined
                  }
                />
              ))}
            </ul>
          </section>
        )
      )}

      {errors.error ? (
        <QueryState error={errors.error} onRetry={() => errors.refetch()} />
      ) : (
        errorItems.length > 0 && (
          <section aria-labelledby="review-errors-title">
            <h2 id="review-errors-title" className="section-title">
              Correos no reconocidos ({errorItems.length})
            </h2>
            <p className="field__hint review-errors__hint">
              Captúralos a mano o copia el texto para corregir el lector. Antes de guardarlo como
              ejemplo de prueba, cambia los datos reales por inventados.
            </p>
            <ul className="review-list">
              {errorItems.map((item) => (
                <ErrorItem key={item.id} item={item} />
              ))}
            </ul>
          </section>
        )
      )}

      {loaded && !pending.error && !errors.error && items.length === 0 && errorItems.length === 0 && (
        <p className="muted">
          Todo al día. Aquí aparecen las compras y movimientos que llegan por correo de Santander.
        </p>
      )}

      <IgnoredEmails />
    </main>
  )
}

function ReviewItem({
  transaction,
  accountsById,
  categories,
  duplicate,
}: {
  transaction: ReviewTransaction
  accountsById: Map<string, Account>
  categories: Category[]
  duplicate?: Transaction
}) {
  const confirm = useConfirmReview()
  const discard = useDiscardReview()

  const account = accountsById.get(transaction.account_id)
  const toAccount = transaction.to_account_id
    ? accountsById.get(transaction.to_account_id)
    : undefined

  // Card payment without amount: suggest the charges of the closed period.
  const card = isCardPaymentWithoutAmount(transaction, toAccount) ? toAccount : undefined
  const period = card ? paidPeriod(transaction.occurred_on, card) : null
  const cardTx = useAccountTransactionsSince(
    card && period ? [card.id] : [],
    period?.start ?? transaction.occurred_on,
  )
  const suggestedCents =
    card && period && cardTx.data ? suggestedPaymentCents(cardTx.data, card, period) : undefined
  const suggestionNote =
    card && period
      ? `Sugerido: saldo del periodo ${formatShortDate(period.start)} – ${formatShortDate(period.end)}`
      : undefined

  const mutationError = confirm.error ?? discard.error

  return (
    <ReviewCard
      transaction={transaction}
      account={account}
      toAccount={toAccount}
      categories={categories}
      duplicate={duplicate}
      suggestedCents={suggestedCents}
      suggestionNote={suggestionNote}
      busy={confirm.isPending || discard.isPending}
      error={mutationError ? dbErrorMessage(mutationError) : null}
      onConfirm={(input) => confirm.mutate({ id: transaction.id, ...input })}
      onDiscard={() => discard.mutate(transaction.id)}
    />
  )
}

function ErrorItem({ item }: { item: ImportError }) {
  const resolve = useResolveImportError()
  return (
    <ImportErrorItem item={item} busy={resolve.isPending} onResolve={() => resolve.mutate(item.id)} />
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
  const list = ignored.data ?? []
  if (ignored.error) return <QueryState error={ignored.error} onRetry={() => ignored.refetch()} />
  if (list.length === 0) return null

  return (
    <details className="ignored-emails">
      <summary className="ignored-emails__summary">
        Ver correos ignorados ({list.length}
        {list.length >= 50 ? '+' : ''})
      </summary>
      <p className="field__hint">
        Correos de Santander que no son movimientos (promociones, avisos). Si alguno sí era un
        movimiento, captúralo a mano.
      </p>
      <ul className="ignored-emails__list">
        {list.map((item) => (
          <li key={item.id} className="ignored-emails__item">
            <span>{item.subject || '(sin asunto)'}</span>
            <span className="muted">
              {receivedFormatter.format(new Date(item.received_at ?? item.created_at))}
            </span>
          </li>
        ))}
      </ul>
    </details>
  )
}
