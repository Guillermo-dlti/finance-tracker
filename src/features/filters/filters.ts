import type { Account } from '../../lib/types'
import { recentLabel } from '../home/homeText'

/*
 * Filters of Movimientos and Gráficas: which accounts, which categories and
 * which kind of movement. An empty list (or kind "") means "all".
 */

export interface Filters {
  accountIds: readonly string[]
  categoryIds: readonly string[]
  /** URL value of the kind ("gastos", …), "" for every kind. */
  kind: string
}

export const NO_FILTERS: Filters = { accountIds: [], categoryIds: [], kind: '' }

/** URL value ("tipo") → label, in the order of the segmented control. */
export const KIND_OPTIONS = [
  { value: '', label: 'Todos' },
  { value: 'gastos', label: 'Gastos' },
  { value: 'ingresos', label: 'Ingresos' },
  { value: 'reembolsos', label: 'Reembolsos' },
  { value: 'transferencias', label: 'Transferencias' },
] as const

/** "a,b" → ["a", "b"]; empty and repeated ids are dropped. */
export function parseIds(value: string | null): string[] {
  return [...new Set((value ?? '').split(',').filter(Boolean))]
}

/** Adds the id if it is not in the list, else takes it out. */
export function toggleId(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
}

/** How many filters are on (each account and category counts). */
export function activeCount(filters: Filters): number {
  return filters.accountIds.length + filters.categoryIds.length + (filters.kind ? 1 : 0)
}

/** Movimientos keeps its filters in the URL: cuenta=a,b · categoria=c · tipo=gastos. */
export function filtersFromParams(params: URLSearchParams): Filters {
  return {
    accountIds: parseIds(params.get('cuenta')),
    categoryIds: parseIds(params.get('categoria')),
    kind: params.get('tipo') ?? '',
  }
}

/** The same params with `filters` written in (and the empty ones removed). */
export function paramsWithFilters(params: URLSearchParams, filters: Filters): URLSearchParams {
  const next = new URLSearchParams(params)
  const write = (key: string, value: string) => {
    if (value) next.set(key, value)
    else next.delete(key)
  }
  write('cuenta', filters.accountIds.join(','))
  write('categoria', filters.categoryIds.join(','))
  write('tipo', filters.kind)
  return next
}

export interface FilterChip {
  type: 'account' | 'category' | 'kind'
  /** Account or category id, or the kind's URL value. */
  id: string
  label: string
}

/**
 * Chips of the active filters: accounts (named like Home's "Recientes ·":
 * their type, or their name when another active account shares it), then
 * categories, then the kind.
 */
export function filterChips(
  filters: Filters,
  accounts: readonly Pick<Account, 'id' | 'type' | 'name' | 'archived'>[],
  categoryName: (id: string) => string | undefined,
): FilterChip[] {
  const active = accounts.filter((a) => !a.archived)
  const chips: FilterChip[] = []
  for (const id of filters.accountIds) {
    const account = accounts.find((a) => a.id === id)
    const label = account
      ? recentLabel(account, account.archived ? [...active, account] : active)
      : 'Cuenta'
    chips.push({ type: 'account', id, label })
  }
  for (const id of filters.categoryIds) {
    chips.push({ type: 'category', id, label: categoryName(id) ?? 'Categoría' })
  }
  const kind = KIND_OPTIONS.find((k) => k.value && k.value === filters.kind)
  if (kind) chips.push({ type: 'kind', id: kind.value, label: kind.label })
  return chips
}

/** The filters without the one a chip stands for. */
export function removeChip(filters: Filters, chip: FilterChip): Filters {
  switch (chip.type) {
    case 'account':
      return { ...filters, accountIds: filters.accountIds.filter((id) => id !== chip.id) }
    case 'category':
      return { ...filters, categoryIds: filters.categoryIds.filter((id) => id !== chip.id) }
    case 'kind':
      return { ...filters, kind: '' }
  }
}
