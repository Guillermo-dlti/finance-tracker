import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { BackHeader } from '../../components/BackHeader'
import { GroupedSection } from '../../components/GroupedSection'
import { HoldButton } from '../../components/HoldButton'
import { Icon } from '../../components/Icon'
import { ListRow } from '../../components/ListRow'
import { ProgressBar } from '../../components/ProgressBar'
import { QueryState } from '../../components/QueryState'
import { Sheet } from '../../components/Sheet'
import { useLookups } from '../../data/lookups'
import {
  useDeleteDebt,
  usePeople,
  usePersonBalances,
  usePersonDebts,
  type PaymentWithTransaction,
} from '../../data/people'
import { useRecentCategoryIds } from '../../data/transactions'
import { DebtForm } from '../../features/people/DebtForm'
import { LinkCharge } from '../../features/people/LinkChargeList'
import { debtShareText } from '../../features/people/debtShare'
import { debtSubtitle, debtTitle, paidText } from '../../features/people/debtText'
import { personSummary } from '../../features/people/debts'
import { useTransactionSheet } from '../../features/transactions/sheetContext'
import { formatShortDate, todayLocal } from '../../lib/dates'
import { dbErrorMessage } from '../../lib/dbErrors'
import { formatCents } from '../../lib/money'
import { shareOrCopy } from '../../lib/share'
import type { Category, DebtBalance, DebtDirection, Person, Transaction } from '../../lib/types'

const BACK = '/mas/personas'

/** One person: the balance, their open debts with what was paid, and the paid-off ones. */
export function PersonScreen() {
  const { personId = '' } = useParams()
  const people = usePeople()
  const person = people.data?.find((p) => p.id === personId)

  if (people.isPending || people.error) {
    return (
      <main className="screen">
        <BackHeader title="Persona" backTo={BACK} backLabel="Personas" />
        <QueryState skeleton="hero" error={people.error} onRetry={() => people.refetch()} />
      </main>
    )
  }
  if (!person) {
    return (
      <main className="screen">
        <BackHeader title="Persona" backTo={BACK} backLabel="Personas" />
        <p className="muted">No encontramos a esta persona.</p>
      </main>
    )
  }
  return <PersonDetail person={person} />
}

type DebtSheet =
  | { kind: 'new'; direction: DebtDirection }
  | { kind: 'edit'; debt: DebtBalance }
  | { kind: 'detail'; debtId: string }
  | { kind: 'share'; text: string }
  | { kind: 'link' }
  | null

/** How long "Copiado" stays up. */
const COPIED_MS = 2000

function PersonDetail({ person }: { person: Person }) {
  const balances = usePersonBalances()
  const debts = usePersonDebts(person.id)
  const { categories, categoriesById } = useLookups()
  const recentCategoryIds = useRecentCategoryIds().data ?? []
  const { openTransactionSheet } = useTransactionSheet()
  const [sheet, setSheet] = useState<DebtSheet>(null)
  const close = () => setSheet(null)
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), COPIED_MS)
    return () => window.clearTimeout(timer)
  }, [copied])

  const balance = balances.data?.find((b) => b.person_id === person.id)
  const summary = personSummary(balance ?? { owed_to_me_cents: 0, i_owe_cents: 0 })
  const all = debts.data?.debts ?? []
  const open = all.filter((d) => d.pending_cents > 0)
  const owedToMe = open.filter((d) => d.direction === 'owed_to_me')
  const iOwe = open.filter((d) => d.direction === 'i_owe')
  const settled = all.filter((d) => d.pending_cents <= 0).reverse()
  const detail = sheet?.kind === 'detail' ? all.find((d) => d.id === sheet.debtId) : undefined
  const today = todayLocal()

  const heroLabel = summary.netCents > 0 ? 'Te debe' : summary.netCents < 0 ? 'Le debes' : null
  // Only when, net, they owe you: otherwise there is nothing to ask for.
  const shareText =
    debts.data && summary.netCents > 0
      ? debtShareText({
          name: person.name,
          debts: all,
          iOweCents: balance?.i_owe_cents ?? 0,
          categoriesById,
        })
      : null

  return (
    <main className="screen">
      <BackHeader
        title={person.name}
        backTo={BACK}
        backLabel="Personas"
        action={
          <span className="header-actions">
            {shareText && (
              <button
                type="button"
                className="pill pill--icon"
                aria-label="Compartir resumen"
                aria-haspopup="dialog"
                onClick={() => setSheet({ kind: 'share', text: shareText })}
              >
                <Icon name="share" size={20} strokeWidth={2} />
              </button>
            )}
            <Link to={`/mas/personas/${person.id}/editar`} className="pill">
              Editar
            </Link>
          </span>
        }
      />

      <div className="account-hero">
        {balances.isPending ? (
          <p className="hero-number">…</p>
        ) : heroLabel ? (
          <>
            <p className="hero-label">{heroLabel}</p>
            <p className="hero-number">{formatCents(Math.abs(summary.netCents))}</p>
          </>
        ) : (
          <p className="hero-number person-hero__even">Están a mano</p>
        )}
        {summary.detail && <p className="hero-sub">{summary.detail}</p>}
        {person.archived && <p className="hero-sub">Archivada</p>}
      </div>

      <div className="person-actions">
        <button
          type="button"
          className="button button--secondary"
          onClick={() => setSheet({ kind: 'new', direction: 'owed_to_me' })}
        >
          Anotar deuda
        </button>
        {!person.archived && (
          <button
            type="button"
            className="button button--secondary"
            aria-haspopup="dialog"
            onClick={() => setSheet({ kind: 'link' })}
          >
            Ligar un cargo
          </button>
        )}
        {!person.archived && (
          <button
            type="button"
            className="button button--secondary"
            onClick={() => openTransactionSheet(undefined, { kind: 'loan', personId: person.id })}
          >
            Le presté
          </button>
        )}
        {(balance?.owed_to_me_cents ?? 0) > 0 && (
          <button
            type="button"
            className="button button--secondary"
            onClick={() =>
              openTransactionSheet(undefined, { kind: 'payment', personId: person.id, type: 'income' })
            }
          >
            Te pagó
          </button>
        )}
        {(balance?.i_owe_cents ?? 0) > 0 && (
          <button
            type="button"
            className="button button--secondary"
            onClick={() =>
              openTransactionSheet(undefined, { kind: 'payment', personId: person.id, type: 'expense' })
            }
          >
            Le pagaste
          </button>
        )}
      </div>

      {debts.isPending || debts.error ? (
        <QueryState error={debts.error} onRetry={() => debts.refetch()} />
      ) : all.length === 0 ? (
        <p className="muted">Sin deudas con {person.name}.</p>
      ) : (
        <div className="stack reveal">
          {owedToMe.length > 0 && (
            <DebtList
              title="Te debe"
              debts={owedToMe}
              categoriesById={categoriesById}
              onSelect={(d) => setSheet({ kind: 'detail', debtId: d.id })}
            />
          )}
          {iOwe.length > 0 && (
            <DebtList
              title="Le debes"
              debts={iOwe}
              categoriesById={categoriesById}
              onSelect={(d) => setSheet({ kind: 'detail', debtId: d.id })}
            />
          )}
          {open.length === 0 && <p className="muted">Nada pendiente con {person.name}.</p>}
          {settled.length > 0 && (
            <details className="ignored-emails settled-debts">
              <summary className="ignored-emails__summary">Saldadas ({settled.length})</summary>
              <DebtList
                debts={settled}
                categoriesById={categoriesById}
                onSelect={(d) => setSheet({ kind: 'detail', debtId: d.id })}
              />
            </details>
          )}
        </div>
      )}

      <Sheet
        open={sheet?.kind === 'new' || sheet?.kind === 'edit'}
        title={sheet?.kind === 'edit' ? 'Editar deuda' : 'Anotar deuda'}
        onClose={close}
        className="sheet--entry"
      >
        {(sheet?.kind === 'new' || sheet?.kind === 'edit') && (
          <DebtForm
            key={sheet.kind === 'edit' ? sheet.debt.id : 'new'}
            personId={person.id}
            initial={sheet.kind === 'edit' ? sheet.debt : undefined}
            defaultDirection={sheet.kind === 'new' ? sheet.direction : undefined}
            categories={categories.data ?? []}
            recentCategoryIds={recentCategoryIds}
            today={today}
            onDone={close}
          />
        )}
      </Sheet>

      <Sheet
        open={sheet?.kind === 'link'}
        title="Ligar un cargo"
        onClose={close}
        className="sheet--list"
      >
        {sheet?.kind === 'link' && (
          <LinkCharge
            personId={person.id}
            onPick={(expense) => {
              // The same form as "¿Alguien te debe parte?", with this person
              // chosen; saving it brings the debt into "Te debe" here.
              close()
              openTransactionSheet(expense, { kind: 'share', personId: person.id })
            }}
          />
        )}
      </Sheet>

      <Sheet open={sheet?.kind === 'share'} title="Compartir resumen" onClose={close}>
        {sheet?.kind === 'share' && (
          <ShareSummary
            initialText={sheet.text}
            onDone={(outcome) => {
              close()
              if (outcome === 'copied') setCopied(true)
            }}
          />
        )}
      </Sheet>

      {copied && (
        <div className="toast-region" role="status">
          <div className="toast toast--plain">Copiado</div>
        </div>
      )}

      <Sheet open={Boolean(detail)} title={detail ? debtTitle(detail, categoriesById) : ''} onClose={close}>
        {detail && (
          <DebtDetail
            debt={detail}
            payments={debts.data?.payments.get(detail.id) ?? []}
            expense={
              detail.transaction_id ? debts.data?.transactions.get(detail.transaction_id) : undefined
            }
            categoriesById={categoriesById}
            onEdit={() => setSheet({ kind: 'edit', debt: detail })}
            onDone={close}
          />
        )}
      </Sheet>
    </main>
  )
}

/**
 * The message for the person, editable, and "Compartir": the system share
 * sheet, or the clipboard when there is none ("Copiado" when it closes).
 */
function ShareSummary({
  initialText,
  onDone,
}: {
  initialText: string
  onDone: (outcome: 'shared' | 'copied') => void
}) {
  const [text, setText] = useState(initialText)
  const [failed, setFailed] = useState(false)

  async function share() {
    setFailed(false)
    const outcome = await shareOrCopy(text)
    if (outcome === 'shared' || outcome === 'copied') onDone(outcome)
    else if (outcome === 'failed') setFailed(true)
    // 'cancelled': the sheet stays, as it was.
  }

  return (
    <div className="form">
      <label className="field">
        <span className="field__label">Mensaje</span>
        <textarea
          className="field__input field__input--textarea share-summary__text"
          rows={8}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      {failed && (
        <p className="alert" role="alert">
          No se pudo copiar. Mantén presionado el mensaje para copiarlo.
        </p>
      )}
      <button
        type="button"
        className="button button--primary"
        disabled={!text.trim()}
        onClick={share}
      >
        Compartir
      </button>
    </div>
  )
}

function DebtList({
  title,
  debts,
  categoriesById,
  onSelect,
}: {
  title?: string
  debts: DebtBalance[]
  categoriesById: Map<string, Category>
  onSelect: (debt: DebtBalance) => void
}) {
  return (
    <GroupedSection title={title} as="ul">
      {debts.map((d) => (
        <li key={d.id}>
          <DebtRow debt={d} categoriesById={categoriesById} onSelect={() => onSelect(d)} />
        </li>
      ))}
    </GroupedSection>
  )
}

/** Description · date and kind; what is pending, and "Pagado $X de $Y" with a bar. */
function DebtRow({
  debt,
  categoriesById,
  onSelect,
}: {
  debt: DebtBalance
  categoriesById: Map<string, Category>
  onSelect: () => void
}) {
  const settled = debt.pending_cents <= 0
  const paid = paidText(debt)
  return (
    <button type="button" className="row debt-row" onClick={onSelect}>
      <span className="row__text">
        <span className="row__title">{debtTitle(debt, categoriesById)}</span>
        <span className="row__subtitle">{debtSubtitle(debt, categoriesById)}</span>
        {!settled && debt.paid_cents > 0 && (
          <span className="debt-row__bar">
            <ProgressBar
              value={debt.paid_cents}
              max={debt.amount_cents}
              label="Pagado"
              valueText={paid ?? ''}
            />
          </span>
        )}
      </span>
      <span className="row__value row__value--strong">
        <span>{formatCents(settled ? debt.amount_cents : debt.pending_cents)}</span>
        <span className="row__value-sub">{settled ? 'Saldada' : (paid ?? 'Pendiente')}</span>
      </span>
      <Icon name="chevronRight" size={16} strokeWidth={2} className="row__chevron" />
    </button>
  )
}

function DebtDetail({
  debt,
  payments,
  expense,
  categoriesById,
  onEdit,
  onDone,
}: {
  debt: DebtBalance
  payments: PaymentWithTransaction[]
  expense: Transaction | undefined
  categoriesById: Map<string, Category>
  onEdit: () => void
  onDone: () => void
}) {
  const { openTransactionSheet } = useTransactionSheet()
  const { accountsById } = useLookups()
  const remove = useDeleteDebt()
  const hasPayments = payments.length > 0

  function openMovement(t: Transaction | undefined) {
    if (!t) return
    onDone()
    openTransactionSheet(t)
  }

  return (
    <div className="form">
      <GroupedSection footer={debtSubtitle(debt, categoriesById)}>
        <ListRow title="Monto" value={formatCents(debt.amount_cents)} />
        <ListRow title="Pagado" value={formatCents(debt.paid_cents)} />
        <ListRow title="Pendiente" value={formatCents(Math.max(0, debt.pending_cents))} strongValue />
      </GroupedSection>

      <GroupedSection title="Pagos">
        {hasPayments ? (
          payments.map((p) => (
            <ListRow
              key={p.id}
              title={p.transaction ? formatShortDate(p.transaction.occurred_on) : 'Pago'}
              subtitle={
                p.transaction ? accountsById.get(p.transaction.account_id)?.name : undefined
              }
              value={formatCents(p.amount_cents)}
              chevron={Boolean(p.transaction)}
              onClick={p.transaction ? () => openMovement(p.transaction) : undefined}
            />
          ))
        ) : (
          <ListRow title={<span className="muted">Sin pagos todavía</span>} />
        )}
      </GroupedSection>

      {remove.error && (
        <p className="alert" role="alert">
          {dbErrorMessage(remove.error)}
        </p>
      )}

      <div className="quick-entry__actions">
        {debt.transaction_id ? (
          <>
            <button
              type="button"
              className="button button--secondary"
              disabled={!expense}
              onClick={() => openMovement(expense)}
            >
              Ver gasto original
            </button>
            <p className="section__footer">Para cambiar cuánto te debe, edita el gasto.</p>
          </>
        ) : (
          <>
            <button type="button" className="button button--secondary" onClick={onEdit}>
              Editar deuda
            </button>
            <HoldButton
              label="Borrar deuda"
              busyLabel="Borrando…"
              busy={remove.isPending}
              disabled={hasPayments}
              onConfirm={() => remove.mutate(debt.id, { onSuccess: onDone })}
            />
            {hasPayments && (
              <p className="section__footer">Tiene pagos: para borrarla, quita primero sus pagos.</p>
            )}
          </>
        )}
      </div>
    </div>
  )
}
