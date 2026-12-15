import { Link } from 'react-router'
import { BackHeader } from '../../components/BackHeader'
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
            <AccountMenu accounts={active} />
          )}
          {archived.length > 0 && (
            <section>
              <h2 className="section-title">Archivadas</h2>
              <AccountMenu accounts={archived} />
            </section>
          )}
        </>
      )}
    </main>
  )
}

function AccountMenu({ accounts }: { accounts: Account[] }) {
  return (
    <ul className="menu">
      {accounts.map((a) => (
        <li key={a.id}>
          <Link to={`/ajustes/cuentas/${a.id}`} className="menu__item">
            <span className="menu__text">
              <span>{a.name}</span>
              <span className="menu__subtitle">
                {ACCOUNT_TYPE_LABELS[a.type]}
                {a.last_four.length > 0 && ` · ${a.last_four.map((d) => `•${d}`).join(', ')}`}
              </span>
            </span>
            <span aria-hidden="true">›</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
