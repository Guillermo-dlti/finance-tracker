import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { QueryState } from '../../components/QueryState'
import { Sheet } from '../../components/Sheet'
import { useAccounts } from '../../data/accounts'
import { useCategories } from '../../data/categories'
import {
  useDeleteTransaction,
  useLastUsedAccountId,
  useRecentCategoryIds,
  useSaveTransaction,
} from '../../data/transactions'
import { todayLocal } from '../../lib/dates'
import { dbErrorMessage } from '../../lib/dbErrors'
import type { Transaction, TransactionInput } from '../../lib/types'
import { TransactionSheetContext } from './sheetContext'
import { TransactionForm } from './TransactionForm'

interface SheetState {
  open: boolean
  editing?: Transaction
  /** Changes on every open so the form starts fresh. */
  key: number
}

export function TransactionSheetProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SheetState>({ open: false, key: 0 })
  const accounts = useAccounts()
  const categories = useCategories()
  const lastAccount = useLastUsedAccountId()
  const recentCategories = useRecentCategoryIds()
  const save = useSaveTransaction()
  const remove = useDeleteTransaction()

  const resetSave = save.reset
  const resetRemove = remove.reset
  const openTransactionSheet = useCallback(
    (transaction?: Transaction) => {
      resetSave()
      resetRemove()
      setState((s) => ({ open: true, editing: transaction, key: s.key + 1 }))
    },
    [resetSave, resetRemove],
  )

  const close = useCallback(() => setState((s) => ({ ...s, open: false })), [])

  const api = useMemo(() => ({ openTransactionSheet }), [openTransactionSheet])

  function handleSubmit(input: TransactionInput) {
    save.mutate({ id: state.editing?.id, input }, { onSuccess: close })
  }

  function handleDelete() {
    if (!state.editing) return
    if (!window.confirm('¿Borrar este movimiento? No se puede deshacer.')) return
    remove.mutate(state.editing.id, { onSuccess: close })
  }

  // If the recent categories fail to load, the chips keep their usual order.
  const loading =
    accounts.isPending || categories.isPending || lastAccount.isPending || recentCategories.isPending
  const loadError = accounts.error ?? categories.error
  const mutationError = save.error ?? remove.error

  return (
    <TransactionSheetContext.Provider value={api}>
      {children}
      <Sheet
        open={state.open}
        title={state.editing ? 'Editar movimiento' : 'Nuevo movimiento'}
        onClose={close}
        className="sheet--entry"
      >
        {loadError ? (
          <p className="alert" role="alert">
            {dbErrorMessage(loadError)}
          </p>
        ) : loading ? (
          <QueryState error={null} />
        ) : (
          <TransactionForm
            key={state.key}
            accounts={accounts.data ?? []}
            categories={categories.data ?? []}
            defaultAccountId={lastAccount.data ?? null}
            recentCategoryIds={recentCategories.data ?? []}
            today={todayLocal()}
            initial={state.editing}
            submitting={save.isPending}
            deleting={remove.isPending}
            error={mutationError ? dbErrorMessage(mutationError) : null}
            onSubmit={handleSubmit}
            onDelete={state.editing ? handleDelete : undefined}
          />
        )}
      </Sheet>
    </TransactionSheetContext.Provider>
  )
}
