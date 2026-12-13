import { useMemo } from 'react'
import type { Account, Category } from '../lib/types'
import { useAccounts } from './accounts'
import { useCategories } from './categories'

/** Accounts and categories indexed by id, for rendering transaction rows. */
export function useLookups() {
  const accounts = useAccounts()
  const categories = useCategories()

  const accountsById = useMemo(
    () => new Map<string, Account>((accounts.data ?? []).map((a) => [a.id, a])),
    [accounts.data],
  )
  const categoriesById = useMemo(
    () => new Map<string, Category>((categories.data ?? []).map((c) => [c.id, c])),
    [categories.data],
  )

  return { accounts, categories, accountsById, categoriesById }
}
