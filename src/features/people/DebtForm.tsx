import { useState, type FocusEvent, type FormEvent } from 'react'
import { CategoryRow } from '../../components/CategoryPicker'
import { DateRow, TextRow } from '../../components/FormRows'
import { SegmentedControl } from '../../components/SegmentedControl'
import { useSaveDebt } from '../../data/people'
import { formatDayHeading } from '../../lib/dates'
import { dbErrorMessage } from '../../lib/dbErrors'
import { centsToInput, formatCents, parseAmountToCents } from '../../lib/money'
import type { Category, DebtBalance, DebtDirection, IOweKind } from '../../lib/types'
import { AmountReadout } from '../transactions/AmountReadout'
import { NumberPad } from '../transactions/NumberPad'
import { pressKey, type PadKey } from '../transactions/keypad'
import { debtBudgetNote } from './debtText'

const DIRECTIONS: { value: DebtDirection; label: string }[] = [
  { value: 'owed_to_me', label: 'Te debe' },
  { value: 'i_owe', label: 'Le debes' },
]

const KINDS: { value: IOweKind; label: string }[] = [
  { value: 'expense', label: 'Un gasto mío' },
  { value: 'borrowed', label: 'Me prestaron dinero' },
]

/**
 * "Anotar deuda": a debt noted by hand, without a movement behind it. A debt
 * you owe must say what it was: "un gasto mío" (with the category its payment
 * will count in) or "me prestaron dinero" (its payment does not count).
 */
export function DebtForm({
  personId,
  initial,
  defaultDirection = 'owed_to_me',
  categories,
  recentCategoryIds = [],
  today,
  onDone,
}: {
  personId: string
  /** A debt noted by hand, to edit it. */
  initial?: DebtBalance
  defaultDirection?: DebtDirection
  categories: Category[]
  recentCategoryIds?: (string | null)[]
  today: string
  onDone: () => void
}) {
  const save = useSaveDebt()
  const [direction, setDirection] = useState<DebtDirection>(initial?.direction ?? defaultDirection)
  const [amount, setAmount] = useState(initial ? centsToInput(initial.amount_cents) : '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [occurredOn, setOccurredOn] = useState(initial?.occurred_on ?? today)
  const [kind, setKind] = useState<IOweKind | null>(initial?.i_owe_kind ?? null)
  const [categoryId, setCategoryId] = useState<string | null>(initial?.category_id ?? null)
  const [validationError, setValidationError] = useState<string | null>(null)
  const [shake, setShake] = useState(0)
  const [typingText, setTypingText] = useState(false)

  // A debt with payments keeps its direction and kind (the database checks it).
  const locked = (initial?.paid_cents ?? 0) > 0
  const categoryOptions = categories.filter(
    (c) => c.kind === 'expense' && c.role === null && (!c.archived || c.id === categoryId),
  )
  const categoryName = categories.find((c) => c.id === categoryId)?.name ?? null
  const note = debtBudgetNote(direction, direction === 'i_owe' ? kind : null, categoryName)

  function press(key: PadKey) {
    const next = pressKey(amount, key)
    if (!next.valid) return setShake((n) => n + 1)
    setAmount(next.value)
    if (validationError) setValidationError(null)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cents = parseAmountToCents(amount)
    if (!cents || cents <= 0) {
      setShake((n) => n + 1)
      return setValidationError('Escribe un monto mayor a cero.')
    }
    if (initial && cents < initial.paid_cents) {
      return setValidationError(
        `No puede ser menor que lo que ya se pagó (${formatCents(initial.paid_cents)}).`,
      )
    }
    if (direction === 'i_owe' && !kind) {
      return setValidationError('Elige qué fue: un gasto tuyo o dinero que te prestaron.')
    }
    if (direction === 'i_owe' && kind === 'expense' && !categoryId) {
      return setValidationError('Elige la categoría del gasto.')
    }
    if (!occurredOn) return setValidationError('Elige una fecha.')
    setValidationError(null)
    const iOwe = direction === 'i_owe'
    save.mutate(
      {
        id: initial?.id,
        input: {
          person_id: personId,
          direction,
          i_owe_kind: iOwe ? kind : null,
          amount_cents: cents,
          description: description.trim() || null,
          occurred_on: occurredOn,
          category_id: iOwe && kind === 'expense' ? categoryId : null,
        },
      },
      { onSuccess: onDone },
    )
  }

  const isTextField = (e: FocusEvent) =>
    e.target instanceof HTMLInputElement && e.target.type === 'text'
  const error = validationError ?? (save.error ? dbErrorMessage(save.error) : null)

  return (
    <form
      className={`quick-entry${typingText ? ' quick-entry--typing' : ''}`}
      onSubmit={handleSubmit}
      onFocus={(e) => isTextField(e) && setTypingText(true)}
      onBlur={(e) => isTextField(e) && setTypingText(false)}
      noValidate
    >
      <div className="quick-entry__top">
        {locked ? (
          <p className="hero-label debt-form__locked">
            {DIRECTIONS.find((d) => d.value === direction)?.label}
          </p>
        ) : (
          <SegmentedControl
            radio
            label="Quién le debe a quién"
            options={DIRECTIONS}
            value={direction}
            onChange={(d) => {
              setDirection(d)
              setValidationError(null)
            }}
          />
        )}
        <AmountReadout value={amount} shake={shake} />
      </div>

      <div className="quick-entry__scroll">
        <div className="group">
          <TextRow
            label="Descripción"
            value={description}
            onChange={setDescription}
            maxLength={200}
          />
          <DateRow
            label="Fecha"
            value={occurredOn}
            text={occurredOn ? dateText(occurredOn, today) : 'Elige'}
            onChange={setOccurredOn}
          />
        </div>

        {direction === 'i_owe' && (
          <section className="section" aria-labelledby="debt-kind-title">
            <div className="section__header">
              <h3 className="section__title" id="debt-kind-title">
                ¿Qué fue?
              </h3>
            </div>
            {locked ? (
              <div className="group">
                <div className="row">
                  <span className="row__title">{KINDS.find((k) => k.value === kind)?.label}</span>
                </div>
              </div>
            ) : (
              <SegmentedControl
                radio
                label="¿Qué fue?"
                options={KINDS}
                value={kind ?? ('' as IOweKind)}
                onChange={(k) => {
                  setKind(k)
                  setValidationError(null)
                }}
              />
            )}
            {kind === 'expense' && (
              <div className="group debt-form__category">
                <CategoryRow
                  options={categoryOptions}
                  recentIds={recentCategoryIds}
                  value={categoryId}
                  onChange={(id) => {
                    setCategoryId(id)
                    setValidationError(null)
                  }}
                />
              </div>
            )}
          </section>
        )}

        {note && (
          <p className="section__footer debt-form__note" aria-live="polite">
            {note}
          </p>
        )}
      </div>

      <div className="quick-entry__bottom">
        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}
        {!typingText && <NumberPad onKey={press} />}
        <button className="button button--primary" type="submit" disabled={save.isPending}>
          {save.isPending ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  )
}

/** "Hoy", "Ayer", "Jueves 10 dic"; with the year when it is not this one. */
function dateText(date: string, today: string): string {
  const text = formatDayHeading(date, today)
  return date.slice(0, 4) === today.slice(0, 4) ? text : `${text} ${date.slice(0, 4)}`
}
