import { useState } from 'react'
import { BackHeader } from '../../components/BackHeader'
import { SelectRow, TextRow } from '../../components/FormRows'
import { GroupedSection } from '../../components/GroupedSection'
import { HoldButton } from '../../components/HoldButton'
import { ListRow } from '../../components/ListRow'
import { QueryState } from '../../components/QueryState'
import { Sheet } from '../../components/Sheet'
import { useLookups } from '../../data/lookups'
import {
  cardKey,
  ingestEndpoint,
  useApiTokens,
  useCreateApiToken,
  useDeleteWalletCard,
  useRevokeApiToken,
  useSaveWalletCard,
  useSeenWalletCards,
  useWalletCards,
  type ApiToken,
  type WalletCard,
} from '../../data/shortcuts'
import { formatShortDate, toDateString } from '../../lib/dates'
import { dbErrorMessage } from '../../lib/dbErrors'
import { copyText } from '../../lib/share'
import type { Account } from '../../lib/types'

type OpenSheet =
  | { kind: 'new-token' }
  | { kind: 'token'; token: ApiToken }
  | { kind: 'card'; card: WalletCard | null; name?: string }
  | null

/** "21 dic" of a timestamp, in local time. */
function dayOf(timestamp: string): string {
  return formatShortDate(toDateString(new Date(timestamp)))
}

function tokenSubtitle(token: ApiToken): string {
  const used = token.last_used_at ? `último uso ${dayOf(token.last_used_at)}` : 'sin usar'
  return `Creado ${dayOf(token.created_at)} · ${used}`
}

/** Más → Atajos de iPhone: tokens for the shortcuts and the Wallet cards' accounts. */
export function ShortcutsScreen() {
  const tokens = useApiTokens()
  const cards = useWalletCards()
  const seen = useSeenWalletCards().data ?? []
  const { accounts, accountsById } = useLookups()
  const [sheet, setSheet] = useState<OpenSheet>(null)
  const [copied, setCopied] = useState(false)
  const close = () => setSheet(null)

  const mapped = new Set((cards.data ?? []).map((c) => cardKey(c.card_name)))
  const unmapped = seen.filter((name) => !mapped.has(cardKey(name)))
  const endpoint = ingestEndpoint()

  async function copyEndpoint() {
    setCopied(await copyText(endpoint))
  }

  return (
    <main className="screen">
      <BackHeader title="Atajos de iPhone" backTo="/mas" backLabel="Más" />

      {tokens.isPending || tokens.error ? (
        <QueryState skeleton="rows" error={tokens.error} onRetry={() => tokens.refetch()} />
      ) : (
        <GroupedSection
          title="Tokens"
          footer="Cada automatización de Atajos se identifica con un token. Si pierdes el iPhone, revócalo aquí."
        >
          {tokens.data.map((token) => (
            <ListRow
              key={token.id}
              title={token.label}
              subtitle={tokenSubtitle(token)}
              chevron
              onClick={() => setSheet({ kind: 'token', token })}
            />
          ))}
          <button
            type="button"
            className="row row--action row--accent"
            onClick={() => setSheet({ kind: 'new-token' })}
          >
            <span className="row__title">Crear token</span>
          </button>
        </GroupedSection>
      )}

      {cards.isPending || cards.error ? (
        <QueryState skeleton="rows" error={cards.error} onRetry={() => cards.refetch()} />
      ) : (
        <GroupedSection
          title="Tarjetas en Wallet"
          footer="El nombre de la tarjeta como lo manda la automatización “Transacción”. Un pago con una tarjeta que no está aquí llega sin cuenta y la eliges en Por revisar."
        >
          {cards.data.map((card) => (
            <ListRow
              key={card.id}
              title={card.card_name}
              value={accountsById.get(card.account_id)?.name ?? '?'}
              chevron
              onClick={() => setSheet({ kind: 'card', card })}
            />
          ))}
          {unmapped.map((name) => (
            <ListRow
              key={`seen-${name}`}
              title={name}
              subtitle="Llegó sin cuenta"
              value={<span className="accent">Elegir cuenta</span>}
              chevron
              onClick={() => setSheet({ kind: 'card', card: null, name })}
            />
          ))}
          <button
            type="button"
            className="row row--action row--accent"
            onClick={() => setSheet({ kind: 'card', card: null })}
          >
            <span className="row__title">Agregar tarjeta</span>
          </button>
        </GroupedSection>
      )}

      <GroupedSection
        title="Dirección del atajo"
        footer={
          copied
            ? 'Copiada. Pégala en la acción “Obtener contenido de URL”.'
            : 'Va en la acción “Obtener contenido de URL” del atajo.'
        }
      >
        <div className="row">
          <span className="row__text">
            <span className="shortcut-code">{endpoint}</span>
          </span>
        </div>
        <button type="button" className="row row--action row--accent" onClick={copyEndpoint}>
          <span className="row__title">Copiar dirección</span>
        </button>
      </GroupedSection>

      <Sheet open={sheet?.kind === 'new-token'} title="Nuevo token" onClose={close}>
        {sheet?.kind === 'new-token' && <NewToken onDone={close} />}
      </Sheet>

      <Sheet open={sheet?.kind === 'token'} title="Token" onClose={close}>
        {sheet?.kind === 'token' && <TokenDetail token={sheet.token} onDone={close} />}
      </Sheet>

      <Sheet
        open={sheet?.kind === 'card'}
        title={sheet?.kind === 'card' && sheet.card ? 'Tarjeta en Wallet' : 'Nueva tarjeta'}
        onClose={close}
      >
        {sheet?.kind === 'card' && (
          <CardForm
            key={sheet.card?.id ?? sheet.name ?? 'new'}
            card={sheet.card}
            initialName={sheet.name}
            accounts={accounts.data ?? []}
            suggestions={sheet.card ? [] : unmapped}
            onDone={close}
          />
        )}
      </Sheet>
    </main>
  )
}

function NewToken({ onDone }: { onDone: () => void }) {
  const create = useCreateApiToken()
  const [label, setLabel] = useState('iPhone')
  const [copied, setCopied] = useState<boolean | null>(null)
  const token = create.data

  if (token) {
    return (
      <div className="form">
        <GroupedSection
          title="Tu token"
          footer="Cópialo ahora y pégalo en el atajo: no se vuelve a mostrar. Si lo pierdes, revócalo y crea otro."
        >
          <div className="row">
            <span className="row__text">
              <span className="shortcut-code" data-testid="new-token">
                {token}
              </span>
            </span>
          </div>
          <button
            type="button"
            className="row row--action row--accent"
            onClick={async () => setCopied(await copyText(token))}
          >
            <span className="row__title">{copied ? 'Copiado' : 'Copiar token'}</span>
          </button>
        </GroupedSection>
        {copied === false && (
          <p className="alert" role="alert">
            No se pudo copiar. Mantén presionado el token para copiarlo a mano.
          </p>
        )}
        <div className="quick-entry__actions">
          <button type="button" className="button button--primary" onClick={onDone}>
            Listo
          </button>
        </div>
      </div>
    )
  }

  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        if (label.trim()) create.mutate(label.trim())
      }}
    >
      <GroupedSection footer="Un nombre para reconocerlo, por ejemplo el del iPhone donde lo usas.">
        <TextRow label="Nombre" value={label} onChange={setLabel} maxLength={60} placeholder="iPhone" />
      </GroupedSection>
      {create.error && (
        <p className="alert" role="alert">
          {dbErrorMessage(create.error)}
        </p>
      )}
      <div className="quick-entry__actions">
        <button
          type="submit"
          className="button button--primary"
          disabled={!label.trim() || create.isPending}
        >
          {create.isPending ? 'Creando…' : 'Crear token'}
        </button>
      </div>
    </form>
  )
}

function TokenDetail({ token, onDone }: { token: ApiToken; onDone: () => void }) {
  const revoke = useRevokeApiToken()
  return (
    <div className="form">
      <GroupedSection>
        <ListRow title="Nombre" value={token.label} />
        <ListRow title="Creado" value={dayOf(token.created_at)} />
        <ListRow
          title="Último uso"
          value={token.last_used_at ? dayOf(token.last_used_at) : 'Sin usar'}
        />
      </GroupedSection>
      {revoke.error && (
        <p className="alert" role="alert">
          {dbErrorMessage(revoke.error)}
        </p>
      )}
      <div className="quick-entry__actions">
        <HoldButton
          label="Revocar token"
          busyLabel="Revocando…"
          busy={revoke.isPending}
          onConfirm={() => revoke.mutate(token.id, { onSuccess: onDone })}
        />
        <p className="section__footer">
          Los atajos que lo usen dejarán de funcionar. No se puede deshacer.
        </p>
      </div>
    </div>
  )
}

function CardForm({
  card,
  initialName,
  accounts,
  suggestions,
  onDone,
}: {
  card: WalletCard | null
  initialName?: string
  accounts: Account[]
  /** Names that arrived without account, to pick instead of typing. */
  suggestions: string[]
  onDone: () => void
}) {
  const save = useSaveWalletCard()
  const remove = useDeleteWalletCard()
  const [name, setName] = useState(card?.card_name ?? initialName ?? '')
  const [accountId, setAccountId] = useState(card?.account_id ?? '')
  const options = accounts
    .filter((a) => !a.archived || a.id === accountId)
    .map((a) => ({ value: a.id, label: a.name }))
  const others = suggestions.filter((s) => cardKey(s) !== cardKey(name))
  const error = save.error ?? remove.error

  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim() || !accountId) return
        save.mutate({ id: card?.id, card_name: name, account_id: accountId }, { onSuccess: onDone })
      }}
    >
      <GroupedSection footer="Escríbelo igual que en Wallet; no importan mayúsculas ni espacios de más.">
        <TextRow
          label="Tarjeta"
          value={name}
          onChange={setName}
          maxLength={100}
          placeholder="Nombre en Wallet"
        />
        <SelectRow
          label="Cuenta"
          value={accountId}
          onChange={setAccountId}
          placeholder="Elige una cuenta"
          options={options}
        />
      </GroupedSection>

      {others.length > 0 && (
        <GroupedSection title="Llegaron sin cuenta">
          {others.map((s) => (
            <ListRow key={s} title={s} onClick={() => setName(s)} />
          ))}
        </GroupedSection>
      )}

      {error && (
        <p className="alert" role="alert">
          {dbErrorMessage(error)}
        </p>
      )}

      <div className="quick-entry__actions">
        <button
          type="submit"
          className="button button--primary"
          disabled={!name.trim() || !accountId || save.isPending}
        >
          {save.isPending ? 'Guardando…' : 'Guardar'}
        </button>
        {card && (
          <HoldButton
            label="Quitar tarjeta"
            busyLabel="Quitando…"
            busy={remove.isPending}
            onConfirm={() => remove.mutate(card.id, { onSuccess: onDone })}
          />
        )}
      </div>
    </form>
  )
}
