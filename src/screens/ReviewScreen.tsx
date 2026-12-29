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
import { useConfirmReview, useDiscardReview, useImportErrorCount, usePendingReview } from '../data/review'
import { useAccountTransactionsSince, useRecentCategoryIds } from '../data/transactions'
import { SwipeRow } from '../components/SwipeRow'
import { AllCaughtUp } from '../features/review/AllCaughtUp'
import { confirmableReviews, type ReviewFields } from '../features/review/confirmAll'
import { PersonPaymentForm } from '../features/review/PersonPaymentForm'
import { ReviewCard, type PaymentStart, type ReviewCardHandle } from '../features/review/ReviewCard'
import { likelyPayer, linkInput, openingDraft } from '../features/review/debtLink'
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

  const items = pending.data?.items ?? []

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
    setConfirmAllFailed(results.filter((r) => r.status === 'rejected').length)
    setConfirmingAll(false)
  }

  return (
    <main className="screen">
      <BackHeader title="Por revisar" backTo={backTo} backLabel={ORIGINS[backTo]} />

      {pending.isPending || pending.error ? (
        <QueryState error={pending.error} onRetry={() => pending.refetch()} />
      ) : items.length > 0 ? (
        <TitledSection
          title={`Importados · ${items.length}`}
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
            {items.map((t) => (
              <ReviewItem
                key={t.id}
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
                    ? pending.data.duplicates.get(t.possible_duplicate_of)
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
}: {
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

  const busy = confirm.isPending || discard.isPending || link.isPending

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
    link.mutate(built.input)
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

  const saved = (p: Promise<unknown>) => p.then(() => true, () => false)

  return (
    <>
      <SwipeRow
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
          onAction: () => saved(discard.mutateAsync(transaction.id)),
        }}
      >
        <ReviewCard
          ref={cardRef}
          transaction={transaction}
          account={account}
          toAccount={toAccount}
          accounts={accounts}
          categories={categories}
          recentCategoryIds={recentCategoryIds}
          duplicate={duplicate}
          suggestedCents={suggestedCents}
          suggestionNote={suggestionNote}
          busy={busy}
          error={linkError ?? (mutationError ? dbErrorMessage(mutationError) : null)}
          onConfirm={(input) => saved(confirm.mutateAsync({ id: transaction.id, ...input }))}
          onDiscard={() => discard.mutate(transaction.id)}
          onReadyChange={onReadyChange}
          debtSuggestion={suggestion}
          senderMemory={memory}
          onLink={handleLink}
          onOpenPayment={canBePayment ? openPayment : undefined}
          onDismissSuggestion={() => onDismissSuggestion(transaction.id)}
        />
      </SwipeRow>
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
            onSubmit={(input) => link.mutate(input, { onSuccess: closePayment })}
          />
        )}
      </Sheet>
    </>
  )
}
