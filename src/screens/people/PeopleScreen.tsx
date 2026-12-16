import { Link } from 'react-router'
import { BackHeader } from '../../components/BackHeader'
import { GroupedSection } from '../../components/GroupedSection'
import { ListRow } from '../../components/ListRow'
import { QueryState } from '../../components/QueryState'
import { usePeople, usePersonBalances } from '../../data/people'
import { personSummary } from '../../features/people/debts'
import { formatCents } from '../../lib/money'
import type { Person, PersonBalance } from '../../lib/types'

const ZERO = { owed_to_me_cents: 0, i_owe_cents: 0 }

/** Más → Personas: everyone with what they owe you and what you owe them. */
export function PeopleScreen() {
  const people = usePeople()
  const balances = usePersonBalances()
  const byPerson = new Map((balances.data ?? []).map((b) => [b.person_id, b]))
  const active = (people.data ?? []).filter((p) => !p.archived)
  const archived = (people.data ?? []).filter((p) => p.archived)
  const owedToMe = (balances.data ?? []).reduce((sum, b) => sum + b.owed_to_me_cents, 0)
  const iOwe = (balances.data ?? []).reduce((sum, b) => sum + b.i_owe_cents, 0)
  const query = people.error ? people : balances

  return (
    <main className="screen">
      <BackHeader title="Personas" backTo="/mas" backLabel="Más" />

      <Link to="/mas/personas/nueva" className="button button--primary">
        Nueva persona
      </Link>

      {people.isPending || balances.isPending || query.error ? (
        <QueryState error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <div className="stack reveal">
          {(owedToMe > 0 || iOwe > 0) && (
            <GroupedSection title="En total">
              <ListRow title="Te deben" value={formatCents(owedToMe)} strongValue />
              <ListRow title="Le debes" value={formatCents(iOwe)} strongValue />
            </GroupedSection>
          )}
          {active.length === 0 ? (
            <p className="muted">
              Agrega a las personas con las que divides gastos o que te prestan o te deben dinero.
            </p>
          ) : (
            <GroupedSection title="Personas">
              <PersonRows people={active} byPerson={byPerson} />
            </GroupedSection>
          )}
          {archived.length > 0 && (
            <GroupedSection title="Archivadas">
              <PersonRows people={archived} byPerson={byPerson} />
            </GroupedSection>
          )}
        </div>
      )}
    </main>
  )
}

function PersonRows({
  people,
  byPerson,
}: {
  people: Person[]
  byPerson: Map<string, PersonBalance>
}) {
  return (
    <>
      {people.map((p) => {
        const summary = personSummary(byPerson.get(p.id) ?? ZERO)
        return (
          <ListRow
            key={p.id}
            to={`/mas/personas/${p.id}`}
            title={p.name}
            subtitle={summary.detail ?? summary.title}
          />
        )
      })}
    </>
  )
}
