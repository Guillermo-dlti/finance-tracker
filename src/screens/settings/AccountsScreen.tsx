import { Link } from 'react-router'
import { BackHeader } from '../../components/BackHeader'
import { GroupedSection } from '../../components/GroupedSection'
import { ListRow } from '../../components/ListRow'
import { QueryState } from '../../components/QueryState'
import { useAccounts } from '../../data/accounts'
import { ACCOUNT_TYPE_LABELS, type Account } from '../../lib/types'

export function AccountsScreen() {
  const accounts = useAccounts()
  const active = (accounts.data ?? []).filter((a) => !a.archived)
  const archived = (accounts.data ?? []).filter((a) => a.archived)

  return (
    <main className="screen">
      <BackHeader title="Cuentas" backTo="/ajustes" backLabel="Ajustes" />

      <Link to="/ajustes/cuentas/nueva" className="button button--primary">
        Nueva cuenta
      </Link>

      {accounts.isPending || accounts.error ? (
        <QueryState error={accounts.error} onRetry={() => accounts.refetch()} />
      ) : (
        <>
          {active.length === 0 ? (
            <p className="muted">Aún no tienes cuentas.</p>
          ) : (
            <GroupedSection>
              <AccountRows accounts={active} />
            </GroupedSection>
          )}
          {archived.length > 0 && (
            <GroupedSection title="Archivadas">
              <AccountRows accounts={archived} />
            </GroupedSection>
          )}
        </>
      )}
    </main>
  )
}

function AccountRows({ accounts }: { accounts: Account[] }) {
  return (
    <>
      {accounts.map((a) => (
        <ListRow
          key={a.id}
          to={`/ajustes/cuentas/${a.id}`}
          title={a.name}
          subtitle={`${ACCOUNT_TYPE_LABELS[a.type]}${
            a.last_four.length > 0 ? ` · ${a.last_four.map((d) => `•${d}`).join(', ')}` : ''
          }`}
        />
      ))}
    </>
  )
}
