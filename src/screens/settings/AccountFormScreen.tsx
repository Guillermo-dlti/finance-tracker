import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { BackHeader } from '../../components/BackHeader'
import { GroupedSection } from '../../components/GroupedSection'
import { TextRow } from '../../components/FormRows'
import { QueryState } from '../../components/QueryState'
import { SegmentedControl } from '../../components/SegmentedControl'
import { useAccounts, useSaveAccount, useSetAccountArchived } from '../../data/accounts'
import { dbErrorMessage } from '../../lib/dbErrors'
import { centsToInput, parseSignedAmountToCents } from '../../lib/money'
import {
  ACCOUNT_TYPE_LABELS,
  type Account,
  type AccountInput,
  type AccountType,
} from '../../lib/types'

const BACK = '/ajustes/cuentas'

export function AccountFormScreen() {
  const { accountId } = useParams()
  const isNew = accountId === 'nueva'
  const accounts = useAccounts()
  const account = accounts.data?.find((a) => a.id === accountId)

  const title = isNew ? 'Nueva cuenta' : 'Editar cuenta'

  if (!isNew && !account) {
    return (
      <main className="screen">
        <BackHeader title={title} backTo={BACK} backLabel="Cuentas" />
        {accounts.isPending || accounts.error ? (
          <QueryState error={accounts.error} onRetry={() => accounts.refetch()} />
        ) : (
          <p className="muted">No se encontró la cuenta.</p>
        )}
      </main>
    )
  }

  return (
    <main className="screen">
      <BackHeader title={title} backTo={BACK} backLabel="Cuentas" />
      <AccountForm key={account?.id ?? 'new'} account={account} />
    </main>
  )
}

const TYPES: AccountType[] = ['debit', 'credit', 'cash']
const DEFAULT_STATEMENT_DAY = 4

function AccountForm({ account }: { account?: Account }) {
  const navigate = useNavigate()
  const save = useSaveAccount()
  const setArchived = useSetAccountArchived()

  const [name, setName] = useState(account?.name ?? '')
  const [type, setType] = useState<AccountType>(account?.type ?? 'debit')
  const [initialBalance, setInitialBalance] = useState(
    account ? centsToInput(account.initial_balance_cents) : '',
  )
  const [lastFour, setLastFour] = useState<string[]>(account?.last_four ?? [])
  const [newLastFour, setNewLastFour] = useState('')
  const [statementDay, setStatementDay] = useState(
    String(account?.statement_day ?? DEFAULT_STATEMENT_DAY),
  )
  const [validationError, setValidationError] = useState<string | null>(null)

  function addLastFour(value: string): string[] | null {
    if (!/^\d{4}$/.test(value)) {
      setValidationError('La terminación debe tener 4 dígitos.')
      return null
    }
    if (lastFour.includes(value)) {
      setValidationError('Esa terminación ya está en la lista.')
      return null
    }
    const next = [...lastFour, value]
    setLastFour(next)
    setNewLastFour('')
    setValidationError(null)
    return next
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim()) return setValidationError('Escribe un nombre.')

    const balance = initialBalance.trim() === '' ? 0 : parseSignedAmountToCents(initialBalance)
    if (balance === null) return setValidationError('El saldo al empezar a registrar no es válido.')

    // Don't lose a typed last-four that wasn't added with the button.
    let finalLastFour = lastFour
    if (newLastFour.trim()) {
      const added = addLastFour(newLastFour.trim())
      if (!added) return
      finalLastFour = added
    }

    let day: number | null = null
    if (type === 'credit') {
      day = Number(statementDay)
      if (!Number.isInteger(day) || day < 1 || day > 31) {
        return setValidationError('El día de corte debe ser entre 1 y 31.')
      }
    }

    setValidationError(null)
    const input: AccountInput = {
      name,
      type,
      initial_balance_cents: balance,
      last_four: type === 'cash' ? [] : finalLastFour,
      statement_day: day,
    }
    save.mutate({ id: account?.id, input }, { onSuccess: () => navigate(BACK) })
  }

  function toggleArchived() {
    if (!account) return
    setArchived.mutate(
      { id: account.id, archived: !account.archived },
      { onSuccess: () => navigate(BACK) },
    )
  }

  const error =
    validationError ??
    (save.error ? dbErrorMessage(save.error) : null) ??
    (setArchived.error ? dbErrorMessage(setArchived.error) : null)

  return (
    <form className="form" onSubmit={handleSubmit} noValidate>
      <SegmentedControl
        radio
        label="Tipo de cuenta"
        options={TYPES.map((t) => ({ value: t, label: ACCOUNT_TYPE_LABELS[t] }))}
        value={type}
        onChange={setType}
      />

      <GroupedSection
        footer={
          <span id="initial-balance-hint">
            {type === 'credit'
              ? 'Lo que debías en la tarjeta antes del primer movimiento que vas a capturar. Lo que debes va en positivo; si tenías saldo a favor, con signo menos.'
              : 'El saldo que tenía la cuenta antes del primer movimiento que vas a capturar.'}
          </span>
        }
      >
        <TextRow
          label="Nombre"
          placeholder="Ej. Débito"
          maxLength={60}
          value={name}
          onChange={setName}
        />
        <TextRow
          label="Saldo inicial"
          placeholder="0.00"
          inputMode="decimal"
          hint="initial-balance-hint"
          value={initialBalance}
          onChange={setInitialBalance}
        />
        {type === 'credit' && (
          <TextRow
            label="Día de corte"
            placeholder="1 a 31"
            inputMode="numeric"
            maxLength={2}
            value={statementDay}
            onChange={(v) => setStatementDay(v.replace(/\D/g, ''))}
          />
        )}
      </GroupedSection>

      {type !== 'cash' && (
        <GroupedSection
          title="Terminaciones"
          footer="Últimos 4 dígitos de la tarjeta y, si aplica, de la cuenta (SPEI). Sirven para importar los correos del banco."
        >
          {lastFour.length > 0 && (
            <ul className="chips group__chips">
              {lastFour.map((value) => (
                <li key={value} className="chip">
                  •{value}
                  <button
                    type="button"
                    className="chip__remove"
                    aria-label={`Quitar terminación ${value}`}
                    onClick={() => setLastFour(lastFour.filter((v) => v !== value))}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="row field-row">
            <input
              className="field-row__input field-row__input--left"
              type="text"
              inputMode="numeric"
              maxLength={4}
              placeholder="4 dígitos"
              aria-label="Nueva terminación"
              value={newLastFour}
              onChange={(e) => setNewLastFour(e.target.value.replace(/\D/g, ''))}
            />
            <button type="button" className="pill" onClick={() => addLastFour(newLastFour)}>
              Agregar
            </button>
          </div>
        </GroupedSection>
      )}

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      <div className="quick-entry__actions">
        <button
          className="button button--primary"
          type="submit"
          disabled={save.isPending || setArchived.isPending}
        >
          {save.isPending ? 'Guardando…' : 'Guardar'}
        </button>

        {account && (
          <button
            className="button button--link"
            type="button"
            disabled={save.isPending || setArchived.isPending}
            onClick={toggleArchived}
          >
            {account.archived ? 'Desarchivar cuenta' : 'Archivar cuenta'}
          </button>
        )}
      </div>
      {account && !account.archived && (
        <p className="section__footer">
          Una cuenta archivada deja de aparecer en Inicio y en el registro rápido; sus
          movimientos se conservan.
        </p>
      )}
    </form>
  )
}
