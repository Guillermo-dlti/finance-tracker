import { describe, expect, it } from 'vitest'
import { CATEGORY_PALETTE, COLOR_NAMES, firstFreeColor, textColorOn, usedExpenseColors } from './palette'

describe('CATEGORY_PALETTE', () => {
  it('has 16 different colors, each with a name', () => {
    expect(CATEGORY_PALETTE).toHaveLength(16)
    expect(new Set(CATEGORY_PALETTE).size).toBe(16)
    for (const c of CATEGORY_PALETTE) expect(COLOR_NAMES[c]).toBeTruthy()
  })
})

describe('textColorOn', () => {
  it('uses white text on dark colors and dark text on light ones', () => {
    expect(textColorOn('#74289f')).toBe('#ffffff')
    expect(textColorOn('#1a588f')).toBe('#ffffff')
    expect(textColorOn('#ed990e')).toBe('#111827')
    expect(textColorOn('#45c1d4')).toBe('#111827')
  })
})

describe('usedExpenseColors / firstFreeColor', () => {
  const cat = (id: string, kind: string, color: string, archived = false) => ({ id, kind, color, archived })

  it('counts only active expense categories other than the one being edited', () => {
    const used = usedExpenseColors(
      [
        cat('a', 'expense', '#257DE0'),
        cat('b', 'expense', '#ed990e'),
        cat('c', 'income', '#843f0f'),
        cat('d', 'expense', '#ed7de5', true),
      ],
      'b',
    )
    expect([...used.keys()]).toEqual(['#257de0'])
    expect(firstFreeColor(used)).toBe('#ed990e')
  })

  it('returns null when all 16 are taken', () => {
    const used = usedExpenseColors(CATEGORY_PALETTE.map((c, i) => cat(`c${i}`, 'expense', c)))
    expect(firstFreeColor(used)).toBeNull()
  })
})
