import { describe, expect, it } from 'vitest'
import type { Account } from '../../lib/types'
import {
  activeCount,
  filterChips,
  filtersFromParams,
  NO_FILTERS,
  paramsWithFilters,
  parseIds,
  removeChip,
  toggleId,
  type Filters,
} from './filters'

// Fake test data only.
const accounts = [
  { id: 'acc-credit', type: 'credit', name: 'Tarjeta Azul', archived: false },
  { id: 'acc-debit', type: 'debit', name: 'Nómina', archived: false },
  { id: 'acc-debit-2', type: 'debit', name: 'Ahorro', archived: false },
  { id: 'acc-old', type: 'cash', name: 'Cartera vieja', archived: true },
] as Account[]
const categories: Record<string, string> = { 'cat-food': 'Comida', 'cat-fun': 'Salidas' }
const categoryName = (id: string) => categories[id]

describe('URL lists', () => {
  it('reads comma-separated ids, one id included', () => {
    expect(parseIds('a,b,,a')).toEqual(['a', 'b'])
    expect(parseIds('acc-1')).toEqual(['acc-1'])
    expect(parseIds(null)).toEqual([])
  })

  it('toggles an id', () => {
    expect(toggleId(['a'], 'b')).toEqual(['a', 'b'])
    expect(toggleId(['a', 'b'], 'a')).toEqual(['b'])
  })

  it('reads and writes the Movimientos params, keeping the month', () => {
    const params = new URLSearchParams('mes=2026-11&cuenta=acc-credit&tipo=gastos')
    const filters = filtersFromParams(params)
    expect(filters).toEqual({ accountIds: ['acc-credit'], categoryIds: [], kind: 'gastos' })

    const next = paramsWithFilters(params, {
      accountIds: ['acc-credit', 'acc-debit'],
      categoryIds: ['cat-food'],
      kind: '',
    })
    expect(next.toString()).toBe('mes=2026-11&cuenta=acc-credit%2Cacc-debit&categoria=cat-food')
    expect(paramsWithFilters(next, NO_FILTERS).toString()).toBe('mes=2026-11')
  })
})

describe('filterChips', () => {
  const filters: Filters = {
    accountIds: ['acc-credit', 'acc-debit'],
    categoryIds: ['cat-food'],
    kind: 'gastos',
  }

  it('lists accounts, categories and the kind', () => {
    expect(filterChips(filters, accounts, categoryName).map((c) => c.label)).toEqual([
      'Crédito',
      'Nómina', // another active debit account: by name
      'Comida',
      'Gastos',
    ])
    expect(activeCount(filters)).toBe(4)
  })

  it('names an archived account by type when no active one shares it', () => {
    const chips = filterChips({ ...NO_FILTERS, accountIds: ['acc-old'] }, accounts, categoryName)
    expect(chips).toEqual([{ type: 'account', id: 'acc-old', label: 'Efectivo' }])
  })

  it('keeps a chip for ids it does not know yet', () => {
    const chips = filterChips(
      { ...NO_FILTERS, accountIds: ['acc-x'], categoryIds: ['cat-x'] },
      [],
      categoryName,
    )
    expect(chips.map((c) => c.label)).toEqual(['Cuenta', 'Categoría'])
  })

  it('has no chips without filters', () => {
    expect(filterChips(NO_FILTERS, accounts, categoryName)).toEqual([])
    expect(activeCount(NO_FILTERS)).toBe(0)
  })

  it('removes the filter a chip stands for', () => {
    const chips = filterChips(filters, accounts, categoryName)
    expect(removeChip(filters, chips[0]).accountIds).toEqual(['acc-debit'])
    expect(removeChip(filters, chips[2]).categoryIds).toEqual([])
    expect(removeChip(filters, chips[3])).toEqual({ ...filters, kind: '' })
  })
})
