import { describe, expect, it } from 'vitest'
import { indexAt, lensLeft, nextIndex, type Segment } from './segmented'

// Three options of 100 px after the track's 4 px padding.
const equal: Segment[] = [
  { left: 4, width: 100 },
  { left: 104, width: 100 },
  { left: 204, width: 100 },
]

// Options as wide as their text ("fit"), with gaps of nothing between them.
const fit: Segment[] = [
  { left: 4, width: 50 },
  { left: 54, width: 120 },
  { left: 174, width: 70 },
]

describe('indexAt', () => {
  it('finds the option whose box holds the finger', () => {
    expect(indexAt(4, equal)).toBe(0)
    expect(indexAt(103.9, equal)).toBe(0)
    expect(indexAt(104, equal)).toBe(1)
    expect(indexAt(250, equal)).toBe(2)
  })

  it('works with options of different widths', () => {
    expect(indexAt(53, fit)).toBe(0)
    expect(indexAt(60, fit)).toBe(1)
    expect(indexAt(173, fit)).toBe(1)
    expect(indexAt(200, fit)).toBe(2)
  })

  it('takes the nearest option when the finger leaves the control', () => {
    expect(indexAt(-40, equal)).toBe(0)
    expect(indexAt(1, equal)).toBe(0)
    expect(indexAt(500, equal)).toBe(2)
    expect(indexAt(305, fit)).toBe(2)
  })

  it('is -1 with no options', () => {
    expect(indexAt(10, [])).toBe(-1)
  })
})

describe('lensLeft', () => {
  it('centers the lens on the finger', () => {
    expect(lensLeft(150, 100, equal)).toBe(100)
  })

  it('stops at the first and last options', () => {
    expect(lensLeft(10, 100, equal)).toBe(4)
    expect(lensLeft(-200, 100, equal)).toBe(4)
    expect(lensLeft(300, 100, equal)).toBe(204)
    expect(lensLeft(900, 70, fit)).toBe(174)
  })

  it('is 0 with no options', () => {
    expect(lensLeft(50, 100, [])).toBe(0)
  })
})

describe('nextIndex', () => {
  it('moves with the arrows and wraps around', () => {
    expect(nextIndex(0, 'ArrowRight', 3)).toBe(1)
    expect(nextIndex(2, 'ArrowRight', 3)).toBe(0)
    expect(nextIndex(0, 'ArrowLeft', 3)).toBe(2)
    expect(nextIndex(1, 'ArrowUp', 3)).toBe(0)
    expect(nextIndex(1, 'ArrowDown', 3)).toBe(2)
  })

  it('jumps to the ends with Home and End', () => {
    expect(nextIndex(1, 'Home', 3)).toBe(0)
    expect(nextIndex(1, 'End', 3)).toBe(2)
  })

  it('starts from an end when nothing is chosen', () => {
    expect(nextIndex(-1, 'ArrowRight', 3)).toBe(0)
    expect(nextIndex(-1, 'ArrowLeft', 3)).toBe(2)
  })

  it('ignores other keys and empty controls', () => {
    expect(nextIndex(0, 'Enter', 3)).toBeNull()
    expect(nextIndex(0, 'a', 3)).toBeNull()
    expect(nextIndex(0, 'ArrowRight', 0)).toBeNull()
  })
})

describe('tab bar positions', () => {
  // Four tabs of 80 px inside a 6 px padding (the floating bar's measures).
  const tabs: Segment[] = [6, 86, 166, 246].map((left) => ({ left, width: 80 }))

  it('maps a finger position to the tab under it', () => {
    expect([10, 90, 170, 300].map((x) => indexAt(x, tabs))).toEqual([0, 1, 2, 3])
  })

  it('picks the nearest tab when the finger leaves the bar', () => {
    expect(indexAt(-40, tabs)).toBe(0)
    expect(indexAt(900, tabs)).toBe(3)
  })

  it('keeps the lens inside the first and last tab while following the finger', () => {
    expect(lensLeft(0, 80, tabs)).toBe(6)
    expect(lensLeft(900, 80, tabs)).toBe(246)
    expect(lensLeft(166, 80, tabs)).toBe(126)
  })
})
