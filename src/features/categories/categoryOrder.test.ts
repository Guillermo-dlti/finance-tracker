import { describe, expect, it } from 'vitest'
import { byName, recentCategories } from './categoryOrder'

const cats = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id }))
const ids = (list: { id: string }[]) => list.map((c) => c.id)

describe('recentCategories', () => {
  it('keeps the newest first and drops repeats', () => {
    expect(ids(recentCategories(cats, ['c', 'a', 'c', 'b', 'a']))).toEqual(['c', 'a', 'b'])
  })

  it('skips empty ids and categories that are not options', () => {
    expect(ids(recentCategories(cats, [null, 'x', 'd', null, 'e']))).toEqual(['d', 'e'])
  })

  it('stops at the count', () => {
    expect(ids(recentCategories(cats, ['f', 'e', 'd', 'c', 'b', 'a'], 3))).toEqual(['f', 'e', 'd'])
    expect(recentCategories(cats, ['f', 'e', 'd', 'c', 'b', 'a'])).toHaveLength(5)
  })

  it('is empty without history', () => {
    expect(recentCategories(cats, [])).toEqual([])
  })
})

describe('byName', () => {
  it('sorts like Spanish, accents included, without changing the input', () => {
    const input = [{ name: 'Ñoquis' }, { name: 'Ómnibus' }, { name: 'Nube' }, { name: 'auto' }]
    expect(byName(input).map((c) => c.name)).toEqual(['auto', 'Nube', 'Ñoquis', 'Ómnibus'])
    expect(input[0].name).toBe('Ñoquis')
  })
})
