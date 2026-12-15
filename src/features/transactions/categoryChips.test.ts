import { describe, expect, it } from 'vitest'
import { allCategories, quickCategories } from './categoryChips'

const cats = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }))
const ids = (list: { id: string }[]) => list.map((c) => c.id)

describe('quickCategories', () => {
  it('puts the most used first and fills up in the given order', () => {
    const { shown, hasMore } = quickCategories(cats, ['d', 'b', 'd', null, 'x'], null, 3)
    expect(ids(shown)).toEqual(['d', 'b', 'a'])
    expect(hasMore).toBe(true)
  })

  it('keeps the given order without history', () => {
    expect(ids(quickCategories(cats, [], null, 3).shown)).toEqual(['a', 'b', 'c'])
  })

  it('adds the chosen category when it is not among the most used', () => {
    const { shown, hasMore } = quickCategories(cats, [], 'e', 3)
    expect(ids(shown)).toEqual(['a', 'b', 'c', 'e'])
    expect(hasMore).toBe(true)
  })

  it('has nothing more when every category fits', () => {
    expect(quickCategories(cats, [], 'e', 4).hasMore).toBe(false)
    expect(quickCategories(cats.slice(0, 2), [], null, 7).hasMore).toBe(false)
  })

  it('lists every category with the quick ones first', () => {
    const { shown } = quickCategories(cats, ['c'], null, 2)
    expect(ids(allCategories(cats, shown))).toEqual(['c', 'a', 'b', 'd', 'e'])
  })
})
