import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { BackHeader } from '../../components/BackHeader'
import { TextRow } from '../../components/FormRows'
import { GroupedSection } from '../../components/GroupedSection'
import { QueryState } from '../../components/QueryState'
import { SwipeRow } from '../../components/SwipeRow'
import {
  useForgetSender,
  usePeople,
  usePersonSenders,
  useSavePerson,
  useSetPersonArchived,
} from '../../data/people'
import { dbErrorMessage } from '../../lib/dbErrors'
import type { Person } from '../../lib/types'

/** /mas/personas/nueva and /mas/personas/:personId/editar */
export function PersonFormScreen() {
  const { personId } = useParams()
  const isNew = !personId
  const people = usePeople()
  const person = people.data?.find((p) => p.id === personId)
  const title = isNew ? 'Nueva persona' : 'Editar persona'
  const back = isNew ? '/mas/personas' : `/mas/personas/${personId}`
  const backLabel = isNew ? 'Personas' : (person?.name ?? 'Persona')

  if (!isNew && !person) {
    return (
      <main className="screen">
        <BackHeader title={title} backTo={back} backLabel="Persona" />
        {people.isPending || people.error ? (
          <QueryState error={people.error} onRetry={() => people.refetch()} />
        ) : (
          <p className="muted">No encontramos a esta persona.</p>
        )}
      </main>
    )
  }

  return (
    <main className="screen">
      <BackHeader title={title} backTo={back} backLabel={backLabel} />
      <PersonForm key={person?.id ?? 'new'} person={person} back={back} />
      {person && <RememberedSenders person={person} />}
    </main>
  )
}

function PersonForm({ person, back }: { person?: Person; back: string }) {
  const navigate = useNavigate()
  const save = useSavePerson()
  const setArchived = useSetPersonArchived()
  const [name, setName] = useState(person?.name ?? '')
  const [validationError, setValidationError] = useState<string | null>(null)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim()) return setValidationError('Escribe un nombre.')
    setValidationError(null)
    save.mutate(
      { id: person?.id, name },
      { onSuccess: (id) => navigate(person ? back : `/mas/personas/${id}`, { replace: !person }) },
    )
  }

  function toggleArchived() {
    if (!person) return
    setArchived.mutate(
      { id: person.id, archived: !person.archived },
      { onSuccess: () => navigate(person.archived ? back : '/mas/personas') },
    )
  }

  const error =
    validationError ??
    (save.error ? dbErrorMessage(save.error) : null) ??
    (setArchived.error ? dbErrorMessage(setArchived.error) : null)
  const busy = save.isPending || setArchived.isPending

  return (
    <form className="form" onSubmit={handleSubmit} noValidate>
      <GroupedSection
        footer={
          person
            ? 'Archivar a una persona la quita de las listas para elegir. Sus deudas se quedan.'
            : 'Solo es un nombre para tus cuentas: la persona no recibe nada.'
        }
      >
        <TextRow label="Nombre" placeholder="Nombre o apodo" maxLength={80} value={name} onChange={setName} />
      </GroupedSection>

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      <div className="quick-entry__actions">
        <button className="button button--primary" type="submit" disabled={busy}>
          {save.isPending ? 'Guardando…' : 'Guardar'}
        </button>
        {person && (
          <button className="button button--link" type="button" disabled={busy} onClick={toggleArchived}>
            {person.archived ? 'Desarchivar' : 'Archivar'}
          </button>
        )}
      </div>
    </form>
  )
}

/** Senders (SPEI accounts) linked to the person, to forget a wrong one. */
function RememberedSenders({ person }: { person: Person }) {
  const senders = usePersonSenders()
  const forget = useForgetSender()
  const mine = (senders.data ?? []).filter((s) => s.person_id === person.id)

  return (
    <section className="section">
      <div className="section__header">
        <h2 className="section__title">Remitentes recordados</h2>
      </div>
      {senders.isPending || senders.error ? (
        <QueryState error={senders.error} onRetry={() => senders.refetch()} />
      ) : mine.length === 0 ? (
        <div className="group">
          <div className="row">
            <span className="row__title muted">Ninguno todavía</span>
          </div>
        </div>
      ) : (
        <ul className="group">
          {mine.map((s) => (
            <SwipeRow
              key={s.sender_key}
              disabled={forget.isPending}
              trailing={{
                label: 'Olvidar',
                tone: 'danger',
                onAction: () => forget.mutateAsync(s.sender_key).then(() => true, () => false),
              }}
            >
              <div className="row">
                <span className="row__text">
                  <span className="row__title sender-row__name">{s.sender_key}</span>
                </span>
                <button
                  type="button"
                  className="button button--link button--destructive"
                  disabled={forget.isPending}
                  aria-label={`Olvidar ${s.sender_key}`}
                  onClick={() => forget.mutate(s.sender_key)}
                >
                  Olvidar
                </button>
              </div>
            </SwipeRow>
          ))}
        </ul>
      )}
      <p className="section__footer">
        {forget.error
          ? dbErrorMessage(forget.error)
          : `Cuando ligas un depósito a ${person.name}, se recuerda quién lo mandó para sugerirlo la próxima vez.`}
      </p>
    </section>
  )
}
