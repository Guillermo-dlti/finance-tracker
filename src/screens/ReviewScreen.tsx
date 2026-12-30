import { useCallback, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { BackHeader } from '../components/BackHeader'
import { GroupedSection, TitledSection } from '../components/GroupedSection'
import { ListRow } from '../components/ListRow'
import { QueryState } from '../components/QueryState'
import { Sheet } from '../components/Sheet'
import { useLookups } from '../data/lookups'
import {
  useOpenDebts,
  usePeople,
  usePersonSenders,
  useSaveTransactionWithDebts,
  useSenderOtherMovements,
} from '../data/people'
import {
  useConfirmReview,
  useDiscardReview,
  useImportErrorCount,
  usePendingReview,
  useRestoreReviews,
  type ConfirmReviewResult,
} from '../data/review'
import {
  findWalletCard,
  useForgetLearnedCards,
  useWalletCardNames,
  useWalletCards,
} from '../data/shortcuts'
import { useAccountTransactionsSince, useRecentCategoryIds } from '../data/transactions'
import { SwipeRow } from '../components/SwipeRow'
import { AllCaughtUp } from '../features/review/AllCaughtUp'
import { confirmableReviews, type ReviewFields } from '../features/review/confirmAll'
import { PersonPaymentForm } from '../features/review/PersonPaymentForm'
import {
  ReviewCard,
  type PaymentStart,
  type ReviewCardHandle,
  type ReviewCardProps,
} from '../features/review/ReviewCard'
import { likelyPayer, linkInput, openingDraft } from '../features/review/debtLink'
import { useLeavingReviews } from '../features/review/useLeavingReviews'
import { useUndoDelete } from '../features/transactions/undoContext'
import { paymentSuggestion, senderKey, type PaymentSuggestion } from '../features/people/debts'
import { debtsOwedBy, type PersonPaymentDraft } from '../features/people/personPayment'
import { senderMemory } from '../features/people/senderMemory'
import {
  isCardPaymentWithoutAmount,
  paidPeriod,
  suggestedPaymentCents,
} from '../features/review/cardPayment'
import { formatShortDate } from '../lib/dates'
import { dbErrorMessage } from '../lib/dbErrors'
import type {
  Account,
  Category,
  DebtBalance,
  Person,
  PersonSender,
  ReviewTransaction,
  Transaction,
} from '../lib/types'

/** Screens that open the inbox; the back button returns there. */
const ORIGINS: Record<string, string> = { '/': 'Inicio', '/mas': 'Más' }

export function ReviewScreen() {
  const { accounts, categories, accountsById } = useLookups()
  const pending = usePendingReview()
  const recentCategoryIds = useRecentCategoryIds().data ?? []
  const emailErrorCount = useImportErrorCount().data ?? 0
  const from = (useLocation().state as { from?: string } | null)?.from
  const backTo = from && ORIGINS[from] ? from : '/'

  const reviews = useLeavingReviews(pending.data?.items ?? [])
  const items = reviews.pending

  // "¿Es el pago de…?": open debts each card may pay, until answered with "No".
  // If people or debts fail to load, the cards simply show no suggestion.
  const people = usePeople().data
  const openDebts = useOpenDebts().data
  const senders = usePersonSenders().data
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(() => new Set())
  const suggestions = new Map<string, PaymentSuggestion>()
  if (people && openDebts && senders) {
    for (const t of items) {
      if (dismissed.has(t.id)) continue
      const s = paymentSuggestion(t, openDebts, senders, people)
      if (s) suggestions.set(t.id, s)
    }
  }
  const dismiss = useCallback(
    (id: string) => setDismissed((prev) => new Set(prev).add(id)),
    [],
  )

  // The Wallet card behind each movement without account, to remember its account.
  const cardNames = useWalletCardNames(items.filter((t) => !t.account_id).map((t) => t.id)).data
  const walletCards = useWalletCards().data
  function walletCardOf(id: string) {
    const name = cardNames?.get(id)
    // Without the mappings there is no knowing whether it has one: offer nothing.
    return name && walletCards ? { name, mapping: findWalletCard(name, walletCards) } : undefined
  }

  // A reviewed card folds away and the notice offers to bring it back.
  const { offerUndo } = useUndoDelete()
  const restore = useRestoreReviews()
  const forget = useForgetLearnedCards()
  function reviewed(
    done: ReviewTransaction[],
    notice: string,
    results: (ConfirmReviewResult | undefined)[] = [],
  ) {
    done.forEach(reviews.leave)
    const learned = results.flatMap((r) => (r?.learned ? [r.learned] : []))
    const failed = results.some((r) => r?.cardNotSaved)
    offerUndo(failed ? `${notice}, sin recordar la tarjeta` : notice, async () => {
      await restore.mutateAsync(done)
      reviews.comeBack(done.map((t) => t.id))
      if (learned.length > 0) await forget.mutateAsync(learned)
    })
  }

  // "Confirmar todos": the cards whose values on screen (edited or not) are complete.
  const confirmReview = useConfirmReview()
  const [confirmingAll, setConfirmingAll] = useState(false)
  const [confirmAllFailed, setConfirmAllFailed] = useState(0)
  const [ready, setReady] = useState<Map<string, ReviewFields>>(() => new Map())
  const reportReady = useCallback((id: string, fields: ReviewFields | null) => {
    setReady((prev) => {
      const next = new Map(prev)
      if (fields) next.set(id, fields)
      else next.delete(id)
      return next
    })
  }, [])
  const confirmable = confirmableReviews(items, ready, new Set(suggestions.keys()))

  async function confirmAll() {
    setConfirmingAll(true)
    setConfirmAllFailed(0)
    const results = await Promise.allSettled(
      confirmable.map((input) => confirmReview.mutateAsync(input)),
    )
    const confirmedIds = new Set(
      confirmable.filter((_, i) => results[i].status === 'fulfilled').map((input) => input.id),
    )
    const confirmed = items.filter((t) => confirmedIds.has(t.id))
    if (confirmed.length > 0) {
      reviewed(
        confirmed,
        confirmed.length === 1
          ? 'Movimiento confirmado'
          : `${confirmed.length} movimientos confirmados`,
        results.map((r) => (r.status === 'fulfilled' ? r.value : undefined)),
      )
    }
    setConfirmAllFailed(results.length - confirmed.length)
    setConfirmingAll(false)
  }

  return (
    <main className="screen">
      <BackHeader
        title="Por revisar"
        backTo={backTo}
        backLabel={ORIGINS[backTo]}
        action={
          items.length > 0 && (
            <span className="review-count">
              {items.length === 1 ? '1 pendiente' : `${items.length} pendientes`}
            </span>
          )
        }
      />

      {pending.isPending || pending.error ? (
        <QueryState error={pending.error} onRetry={() => pending.refetch()} />
      ) : reviews.shown.length > 0 ? (
        <TitledSection
          title="Importados"
          action={
            confirmable.length > 0 && (
              <button
                type="button"
                className="section__action"
                disabled={confirmingAll}
                onClick={confirmAll}
              >
                {confirmingAll ? 'Confirmando…' : `Confirmar todos (${confirmable.length})`}
              </button>
            )
          }
          footer={
            confirmAllFailed > 0 && (
              <span className="danger" role="alert">
                {confirmAllFailed === 1
                  ? 'No se pudo confirmar 1 movimiento. Revisa tu conexión.'
                  : `No se pudieron confirmar ${confirmAllFailed} movimientos. Revisa tu conexión.`}
              </span>
            )
          }
        >
          <ul className="review-list">
            {reviews.shown.map((t) => (
              <ReviewItem
                key={reviews.keyOf(t.id)}
                leaving={reviews.isLeaving(t.id)}
                onConfirmed={(result) => reviewed([t], 'Movimiento confirmado', [result])}
                walletCard={walletCardOf(t.id)}
                onDiscarded={() => reviewed([t], 'Movimiento descartado')}
                onLinked={() => reviews.leave(t)}
                transaction={t}
                accountsById={accountsById}
                accounts={accounts.data ?? []}
                categories={categories.data ?? []}
                recentCategoryIds={recentCategoryIds}
                onReadyChange={reportReady}
                suggestion={suggestions.get(t.id)}
                openDebts={openDebts ?? []}
                people={people ?? []}
                senders={senders ?? []}
                onDismissSuggestion={dismiss}
                duplicate={
                  t.possible_duplicate_of
                    ? pending.data?.duplicates.get(t.possible_duplicate_of)
                    : undefined
                }
              />
            ))}
          </ul>
        </TitledSection>
      ) : (
        <AllCaughtUp />
      )}

      {emailErrorCount > 0 && (
        <GroupedSection>
          <ListRow title="Correos no reconocidos" to="/mas/correos" badge={emailErrorCount} />
        </GroupedSection>
      )}
    </main>
  )
}

function ReviewItem({
  leaving,
  onConfirmed,
  onDiscarded,
  onLinked,
  transaction,
  accountsById,
  accounts,
  categories,
  recentCategoryIds,
  onReadyChange,
  suggestion,
  openDebts,
  people,
  senders,
  onDismissSuggestion,
  duplicate,
  walletCard,
}: {
  /** Already reviewed: the card folds away. */
  leaving: boolean
  onConfirmed: (result: ConfirmReviewResult | undefined) => void
  walletCard?: ReviewCardProps['walletCard']
  onDiscarded: () => void
  /** Confirmed as a person's payment; that is undone from the movement, not from the notice. */
  onLinked: () => void
  transaction: ReviewTransaction
  accountsById: Map<string, Account>
  accounts: Account[]
  categories: Category[]
  recentCategoryIds: (string | null)[]
  onReadyChange: (id: string, fields: ReviewFields | null) => void
  suggestion?: PaymentSuggestion
  openDebts: DebtBalance[]
  people: Person[]
  senders: PersonSender[]
  onDismissSuggestion: (id: string) => void
  duplicate?: Transaction
}) {
  const confirm = useConfirmReview()
  const discard = useDiscardReview()
  const link = useSaveTransactionWithDebts()
  const [linkError, setLinkError] = useState<string | null>(null)
  const cardRef = useRef<ReviewCardHandle>(null)
  // "Es un pago de una persona": what the sheet starts with; kept while it closes.
  const [payment, setPayment] = useState<
    (PaymentStart & { draft: PersonPaymentDraft | null; key: number }) | null
  >(null)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const closePayment = useCallback(() => setPaymentOpen(false), [])
  const canBePayment =
    transaction.type === 'income' &&
    people.some((p) => debtsOwedBy(openDebts, p.id).length > 0)

  // "Recordar esta cuenta": starts off if the sender pays for someone else or
  // has movements that are not debt payments.
  const otherMovements = useSenderOtherMovements(
    suggestion || paymentOpen ? senderKey(transaction.merchant) : null,
    transaction.id,
  ).data
  const memory = suggestion
    ? senderMemory(transaction.merchant, suggestion.person, senders, people, otherMovements)
    : null

  const account = transaction.account_id ? accountsById.get(transaction.account_id) : undefined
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

  const mutationError = confirm.error ?? discard.error ?? link.error

  const busy = leaving || confirm.isPending || discard.isPending || link.isPending

  function handleLink(budgetMonth: string | null, rememberSender: boolean) {
    if (!suggestion) return
    const built = linkInput(
      transaction,
      suggestion,
      categories,
      openDebts,
      budgetMonth,
      rememberSender,
    )
    if ('error' in built) {
      setLinkError(built.error)
      return
    }
    setLinkError(null)
    link.mutate(built.input, { onSuccess: onLinked })
  }

  function openPayment(start: PaymentStart) {
    link.reset()
    setLinkError(null)
    const payer = likelyPayer(transaction.merchant, suggestion, senders, openDebts)
    setPayment((prev) => ({
      ...start,
      draft: payer
        ? openingDraft(payer, start.amountCents, suggestion, openDebts, start.budgetMonth)
        : null,
      key: (prev?.key ?? 0) + 1,
    }))
    setPaymentOpen(true)
  }

  const saved = <T,>(p: Promise<T>, onSaved: (result: T) => void) =>
    p.then(
      (result) => {
        onSaved(result)
        return true
      },
      () => false,
    )
  const discardCard = () => saved(discard.mutateAsync(transaction.id), onDiscarded)

  return (
    <>
      <li className="review-item" data-leaving={leaving || undefined} inert={leaving}>
        <div className="review-item__clip">
          <SwipeRow
            as="div"
            className="swipe-row--page"
            disabled={busy}
            leading={{
              label: 'Confirmar',
              tone: 'accent',
              onAction: () => cardRef.current?.confirm() ?? false,
            }}
            trailing={{
              label: 'Descartar',
              tone: 'neutral',
              onAction: discardCard,
            }}
          >
            <ReviewCard
              ref={cardRef}
              transaction={transaction}
              account={account}
              toAccount={toAccount}
              accounts={accounts}
              walletCard={walletCard}
              categories={categories}
              recentCategoryIds={recentCategoryIds}
              duplicate={duplicate}
              suggestedCents={suggestedCents}
              suggestionNote={suggestionNote}
              busy={busy}
              error={linkError ?? (mutationError ? dbErrorMessage(mutationError) : null)}
              onConfirm={(input) =>
                saved(confirm.mutateAsync({ id: transaction.id, ...input }), onConfirmed)
              }
              onDiscard={() => void discardCard()}
              onReadyChange={onReadyChange}
              debtSuggestion={suggestion}
              senderMemory={memory}
              onLink={handleLink}
              onOpenPayment={canBePayment ? openPayment : undefined}
              onDismissSuggestion={() => onDismissSuggestion(transaction.id)}
            />
          </SwipeRow>
        </div>
      </li>
      <Sheet open={paymentOpen} title="Pago de una persona" onClose={closePayment}>
        {payment && (
          <PersonPaymentForm
            key={payment.key}
            transaction={transaction}
            amountCents={payment.amountCents}
            initialAccountId={payment.accountId}
            initialDraft={payment.draft}
            accounts={accounts}
            categories={categories}
            recentCategoryIds={recentCategoryIds}
            people={people}
            openDebts={openDebts}
            senders={senders}
            otherMovements={otherMovements}
            busy={busy}
            error={link.error ? dbErrorMessage(link.error) : null}
            onSubmit={(input) =>
              link.mutate(input, {
                onSuccess: () => {
                  closePayment()
                  onLinked()
                },
              })
            }
          />
        )}
      </Sheet>
    </>
  )
}
