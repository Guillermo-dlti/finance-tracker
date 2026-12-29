import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { QueryState } from '../../components/QueryState'
import { Sheet } from '../../components/Sheet'
import { useAccounts } from '../../data/accounts'
import { useCategories } from '../../data/categories'
import {
  useOpenDebts,
  usePeople,
  usePersonSenders,
  useSaveTransactionWithDebts,
  useSenderOtherMovements,
  useTransactionDebts,
} from '../../data/people'
import {
  useDeleteTransaction,
  useLastUsedAccountId,
  useRecentCategoryIds,
  useSaveTransaction,
} from '../../data/transactions'
import { todayLocal } from '../../lib/dates'
import { dbErrorMessage } from '../../lib/dbErrors'
import type { Transaction, TransactionInput } from '../../lib/types'
import { resolvePrefill, type EntryPrefill } from '../people/debtEntry'
import { senderKey } from '../people/debts'
import { TransactionSheetContext } from './sheetContext'
import { TransactionForm, type DebtChanges } from './TransactionForm'

interface SheetState {
  open: boolean
  editing?: Transaction
  prefill?: EntryPrefill
  /** Changes on every open so the form starts fresh. */
  key: number
}

export function TransactionSheetProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SheetState>({ open: false, key: 0 })
  const accounts = useAccounts()
  const categories = useCategories()
  const lastAccount = useLastUsedAccountId()
  const recentCategories = useRecentCategoryIds()
  const people = usePeople()
  const openDebts = useOpenDebts()
  const editingDebts = useTransactionDebts(state.open ? state.editing?.id : undefined)
  // "Recordar esta cuenta" when an imported movement is linked to a person.
  const senders = usePersonSenders()
  const senderMovements = useSenderOtherMovements(
    state.open ? senderKey(state.editing?.merchant) : null,
    state.editing?.id,
  )
  const save = useSaveTransaction()
  const saveWithDebts = useSaveTransactionWithDebts()
  const remove = useDeleteTransaction()

  const resetSave = save.reset
  const resetSaveWithDebts = saveWithDebts.reset
  const resetRemove = remove.reset
  const openTransactionSheet = useCallback(
    (transaction?: Transaction, prefill?: EntryPrefill) => {
      resetSave()
      resetSaveWithDebts()
      resetRemove()
      setState((s) => ({ open: true, editing: transaction, prefill, key: s.key + 1 }))
    },
    [resetSave, resetSaveWithDebts, resetRemove],
  )

  const close = useCallback(() => setState((s) => ({ ...s, open: false })), [])

  const api = useMemo(() => ({ openTransactionSheet }), [openTransactionSheet])

  function handleSubmit(input: TransactionInput, debts: DebtChanges) {
    const id = state.editing?.id
    // Only movements with (or that had) debts or income parts go through
    // save_transaction.
    if (
      debts.shares !== undefined ||
      debts.payments !== undefined ||
      debts.incomeParts !== undefined
    ) {
      saveWithDebts.mutate(
        {
          id,
          fields: input,
          shares: debts.shares,
          payments: debts.payments,
          incomeParts: debts.incomeParts,
          rememberSender: debts.rememberSender,
        },
        { onSuccess: close },
      )
    } else {
      save.mutate({ id, input }, { onSuccess: close })
    }
  }

  function handleDelete() {
    if (!state.editing) return
    // The hold-to-delete button is the confirmation.
    remove.mutate(state.editing.id, { onSuccess: close })
  }

  // If the recent categories, people or debts fail to load, the form still
  // works without them; the debts of the movement being edited must load.
  const loading =
    accounts.isPending ||
    categories.isPending ||
    lastAccount.isPending ||
    recentCategories.isPending ||
    people.isPending ||
    openDebts.isPending ||
    (Boolean(state.editing) && editingDebts.isPending)
  const loadError = accounts.error ?? categories.error ?? (state.editing ? editingDebts.error : null)
  const mutationError = save.error ?? saveWithDebts.error ?? remove.error
  const prefill = state.prefill
    ? resolvePrefill(state.prefill, categories.data ?? [], openDebts.data ?? [])
    : undefined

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
            people={people.data ?? []}
            openDebts={openDebts.data ?? []}
            initialDebts={state.editing ? editingDebts.data : undefined}
            senders={senders.data ?? []}
            // Unknown until the senders load too: no switch before then.
            senderOtherMovements={senders.data ? senderMovements.data : undefined}
            prefill={prefill}
            submitting={save.isPending || saveWithDebts.isPending}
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
