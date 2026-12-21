import { describe, expect, it } from 'vitest'
import {
  canShowYear,
  centerAt,
  dragPosition,
  isSingleMonth,
  monthFromIndex,
  monthIndex,
  monthTitle,
  releaseMonth,
  slotPose,
  stepMonth,
  stripCenters,
  yearCells,
} from './months'

const SLOT = 128

describe('month indexes', () => {
  it('round-trips across the year end', () => {
    expect(monthFromIndex(monthIndex('2026-12') + 1)).toBe('2027-01')
    expect(monthFromIndex(monthIndex('2027-01') - 1)).toBe('2026-12')
    expect(monthIndex('2026-02') - monthIndex('2025-11')).toBe(3)
  })

  it('titles the month', () => {
    expect(monthTitle('2026-12')).toBe('Diciembre 2026')
    expect(monthTitle('2027-09')).toBe('Septiembre 2027')
  })
})

describe('stepMonth', () => {
  it('goes back and forward with no limits', () => {
    expect(stepMonth('2026-12', 1, {})).toBe('2027-01')
    expect(stepMonth('2026-01', -1, {})).toBe('2025-12')
  })

  it('stops at the limits', () => {
    const bounds = { min: '2026-11', max: '2026-12' }
    expect(stepMonth('2026-12', 1, bounds)).toBeNull()
    expect(stepMonth('2026-12', -1, bounds)).toBe('2026-11')
    expect(stepMonth('2026-11', -1, bounds)).toBeNull()
  })

  it('knows a single month', () => {
    expect(isSingleMonth({ min: '2026-12', max: '2026-12' })).toBe(true)
    expect(isSingleMonth({ max: '2026-12' })).toBe(false)
    expect(isSingleMonth({})).toBe(false)
  })
})

describe('dragPosition', () => {
  const at = monthIndex('2026-12')

  it('follows the finger: right shows the previous month', () => {
    expect(dragPosition('2026-12', SLOT / 2, SLOT, {})).toBeCloseTo(at - 0.5)
    expect(dragPosition('2026-12', -SLOT / 4, SLOT, {})).toBeCloseTo(at + 0.25)
  })

  it('goes at most about one month, then resists', () => {
    const far = dragPosition('2026-12', -SLOT * 3, SLOT, {})
    expect(far).toBeGreaterThan(at + 1)
    expect(far).toBeLessThan(at + 1.5)
  })

  it('resists past a limit', () => {
    const bounds = { max: '2026-12' }
    const pos = dragPosition('2026-12', -SLOT / 2, SLOT, bounds)
    expect(pos).toBeGreaterThan(at)
    expect(pos).toBeLessThan(at + 0.3)
    // The other way still follows the finger.
    expect(dragPosition('2026-12', SLOT / 2, SLOT, bounds)).toBeCloseTo(at - 0.5)
  })
})

describe('releaseMonth', () => {
  it('stays on short, slow drags', () => {
    expect(releaseMonth('2026-12', 30, 0.1, {})).toBe('2026-12')
    expect(releaseMonth('2026-12', -39, 0, {})).toBe('2026-12')
  })

  it('moves past 40 px', () => {
    expect(releaseMonth('2026-12', 41, 0.1, {})).toBe('2026-11')
    expect(releaseMonth('2026-12', -60, 0, {})).toBe('2027-01')
  })

  it('moves on a quick flick, by its direction', () => {
    expect(releaseMonth('2026-12', -12, -0.8, {})).toBe('2027-01')
    expect(releaseMonth('2026-12', 12, 0.8, {})).toBe('2026-11')
    // A tiny jitter is not a flick.
    expect(releaseMonth('2026-12', 4, 2, {})).toBe('2026-12')
  })

  it('stays inside the limits', () => {
    expect(releaseMonth('2026-12', -80, -1, { max: '2026-12' })).toBe('2026-12')
    expect(releaseMonth('2026-12', 80, 1, { max: '2026-12' })).toBe('2026-11')
  })
})

describe('slotPose', () => {
  it('shows the middle month whole and its neighbors smaller and fainter', () => {
    expect(slotPose(0)).toEqual({ scale: 1, opacity: 1 })
    const side = slotPose(1)
    expect(side.scale).toBeCloseTo(0.82)
    expect(side.opacity).toBeCloseTo(0.45)
    expect(slotPose(-1)).toEqual(side)
    expect(slotPose(2).opacity).toBe(0)
  })
})

describe('yearCells', () => {
  it('marks the chosen, the out-of-range and the months with movements', () => {
    const cells = yearCells(2026, '2026-12', { max: '2026-12' }, new Set(['2026-03']))
    expect(cells).toHaveLength(12)
    expect(cells.map((c) => c.label).slice(0, 3)).toEqual(['Ene', 'Feb', 'Mar'])
    expect(cells[11]).toMatchObject({ month: '2026-12', selected: true, disabled: false })
    expect(cells[2]).toMatchObject({ marked: true, name: 'marzo 2026' })
    expect(cells.filter((c) => c.disabled)).toHaveLength(0)
    expect(yearCells(2027, '2026-12', { max: '2026-12' }).every((c) => c.disabled)).toBe(true)
  })

  it('moves between years only inside the limits', () => {
    expect(canShowYear(2026, 1, { max: '2026-12' })).toBe(false)
    expect(canShowYear(2026, -1, { max: '2026-12' })).toBe(true)
    expect(canShowYear(2026, -1, { min: '2026-01' })).toBe(false)
    expect(canShowYear(2026, 1, {})).toBe(true)
  })
})

describe('strip layout', () => {
  it('spaces the months by their widths', () => {
    expect(stripCenters([100, 60, 120], 10)).toEqual([0, 90, 190])
  })

  it('places fractional positions between neighbors', () => {
    const centers = [0, 90, 190]
    expect(centerAt(centers, 1)).toBe(90)
    expect(centerAt(centers, 1.5)).toBe(140)
    expect(centerAt(centers, 0.25)).toBe(22.5)
    // A little past the end (rubber band) keeps the last spacing.
    expect(centerAt(centers, 2.2)).toBeCloseTo(210)
  })
})
