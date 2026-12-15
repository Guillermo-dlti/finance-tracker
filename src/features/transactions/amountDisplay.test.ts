import { describe, expect, it } from 'vitest'
import { amountGhost } from './amountDisplay'

describe('amountGhost', () => {
  it.each([
    ['', '0.00'],
    ['185', '.00'],
    ['1,234', '.00'],
    ['185.', '00'],
    ['185.5', '0'],
    ['185.50', ''],
    ['12,', '00'],
    ['12,5', '0'],
    ['12,50', ''],
    ['1.2.3', ''],
  ])('%j → %j', (typed, ghost) => {
    expect(amountGhost(typed)).toBe(ghost)
  })
})
