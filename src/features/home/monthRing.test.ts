import { describe, expect, it } from 'vitest'
import { monthRing, type RingTicket } from './monthRing'

// Invented amounts only. Budget: $20,000 in December (31 days).
const BUDGET = 2_000_000
const clean = (s: string | null) => s?.replace(/\s/g, ' ') ?? null

/** A ticket like budgetTicket's, without fixed expenses still to pay. */
function ticket(costCents: number, today: string, budgetCents = BUDGET): RingTicket {
  const [y, m, d] = today.split('-').map(Number)
  const daysLeft = new Date(y, m, 0).getDate() - d + 1
  const leftCents = budgetCents - costCents
  return {
    costCents,
    budgetCents,
    overCents: Math.max(0, costCents - budgetCents),
    leftCents,
    daysLeft,
    perDayCents: leftCents > 0 ? Math.floor(leftCents / daysLeft) : 0,
  }
}

describe('monthRing', () => {
  it('fills the first lap within the budget and spreads what is left per day', () => {
    const ring = monthRing(ticket(900_000, '2026-12-17'), '2026-12', '2026-12-17')
    expect(ring.caption).toBe('Diciembre · día 17 de 31')
    expect(ring.first).toBeCloseTo(0.45)
    expect(ring.second).toBe(0)
    expect(ring.over).toBe(false)
    expect(ring.paceFraction).toBeCloseTo(17 / 31)
    expect(ring.result).toBeNull()
    expect(ring.centerLabel).toBe('Te quedan')
    expect(ring.amountCents).toBe(1_100_000)
    // $11,000 over the 15 days left, counting today.
    expect(clean(ring.centerDetail)).toBe('$733.33 por día')
    // Pace today: $20,000 × 17 / 31 = $10,967.74, and it cost $9,000.
    expect(ring.tiles.map((t) => [t.label, clean(t.value), t.tone])).toEqual([
      ['Te costó', '$9,000', null],
      ['Presupuesto', '$20,000', null],
      ['Vs. ritmo', '−$1,968', 'under'],
    ])
    expect(clean(ring.ariaLabel)).toBe(
      'Diciembre, te quedan $11,000.00, $733.33 por día, vas $1,968 abajo del ritmo de hoy',
    )
  })

  it('closes the first lap at exactly 100 %, still in the accent', () => {
    const ring = monthRing(ticket(BUDGET, '2026-12-17'), '2026-12', '2026-12-17')
    expect(ring.first).toBe(1)
    expect(ring.second).toBe(0)
    expect(ring.over).toBe(false)
    expect(ring.centerLabel).toBe('Te quedan')
    expect(ring.amountCents).toBe(0)
    expect(ring.centerDetail).toBeNull()
    expect(ring.tiles[2]).toMatchObject({ value: '+$9,032', tone: 'over' })
  })

  it('starts a coral second lap when the budget is passed', () => {
    const ring = monthRing(ticket(2_100_000, '2026-12-17'), '2026-12', '2026-12-17')
    expect(ring.first).toBe(1)
    expect(ring.second).toBeCloseTo(0.05)
    expect(ring.over).toBe(true)
    expect(ring.centerLabel).toBe('Te pasaste por')
    expect(ring.amountCents).toBe(100_000)
    expect(ring.centerDetail).toBe('105% del presupuesto')
    expect(ring.tiles[2]).toMatchObject({ value: '+$10,032', tone: 'over' })
    expect(clean(ring.ariaLabel)).toBe(
      'Diciembre, te pasaste por $1,000.00, gastaste 105% del presupuesto, vas $10,032 arriba del ritmo de hoy',
    )
  })

  it('keeps the ring full past 200 %', () => {
    const ring = monthRing(ticket(5_000_000, '2026-12-17'), '2026-12', '2026-12-17')
    expect(ring.first).toBe(1)
    expect(ring.second).toBe(1)
    expect(ring.centerDetail).toBe('250% del presupuesto')
  })

  it('rounds the percentage up once the budget is passed', () => {
    // $20,001 of $20,000 is 100.005 %: it says 101 %, never 100 %.
    expect(monthRing(ticket(2_000_100, '2026-12-17'), '2026-12', '2026-12-17').centerDetail).toBe(
      '101% del presupuesto',
    )
  })

  it('puts the pace one day in on day 1', () => {
    const ring = monthRing(ticket(0, '2026-12-01'), '2026-12', '2026-12-01')
    expect(ring.caption).toBe('Diciembre · día 1 de 31')
    expect(ring.first).toBe(0)
    expect(ring.paceFraction).toBeCloseTo(1 / 31)
    // $20,000 / 31 = $645.16
    expect(ring.tiles[2]).toMatchObject({ value: '−$645', tone: 'under' })
    expect(clean(ring.centerDetail)).toBe('$645.16 por día')
  })

  it('puts the pace on the whole budget on the last day', () => {
    const ring = monthRing(ticket(1_950_000, '2026-12-31'), '2026-12', '2026-12-31')
    expect(ring.caption).toBe('Diciembre · día 31 de 31')
    expect(ring.paceFraction).toBe(1)
    expect(ring.tiles[2]).toMatchObject({ value: '−$500', tone: 'under' })
    expect(clean(ring.centerDetail)).toBe('$500.00 por día')
  })

  it('says it is on pace when the difference rounds to zero', () => {
    // Pace on day 31 is the whole budget; 30 cents under rounds to $0.
    const ring = monthRing(ticket(BUDGET - 30, '2026-12-31'), '2026-12', '2026-12-31')
    expect(ring.tiles[2]).toMatchObject({ value: '$0', tone: null })
    expect(ring.ariaLabel).toContain('vas justo en el ritmo de hoy')
  })

  it('shows an empty ring with a budget of 0, without dividing by it', () => {
    const ring = monthRing(ticket(50_000, '2026-12-17', 0), '2026-12', '2026-12-17')
    expect(ring.first).toBe(0)
    expect(ring.second).toBe(0)
    expect(ring.paceFraction).toBeNull()
    expect(ring.centerDetail).toBe('Puedes gastar $0 este mes')
    expect(ring.tiles[1].value).toBe('$0')
    expect(ring.tiles[2]).toEqual({ label: 'Vs. ritmo', value: '—', tone: null })
    expect([ring.first, ring.second, ring.amountCents].every(Number.isFinite)).toBe(true)
    expect(clean(ring.ariaLabel)).toBe('Diciembre, te pasaste por $500.00, puedes gastar $0 este mes')
  })

  it('drops the pace in a past month and says how it ended', () => {
    const saved = monthRing(ticket(1_800_000, '2026-12-17'), '2026-11', '2026-12-17')
    expect(saved.caption).toBe('Noviembre')
    expect(saved.paceFraction).toBeNull()
    expect(saved.centerDetail).toBe('90% del presupuesto')
    expect(saved.tiles[2]).toEqual({ label: 'Ahorraste', value: '$2,000', tone: 'under' })
    expect(saved.result).toEqual({ label: 'Ahorraste', cents: 200_000, over: false })

    const passed = monthRing(ticket(2_300_000, '2026-12-17'), '2026-11', '2026-12-17')
    expect(passed.tiles[2]).toEqual({ label: 'Te pasaste', value: '$3,000', tone: 'over' })
    expect(passed.result).toEqual({ label: 'Te pasaste', cents: 300_000, over: true })
    expect(clean(passed.ariaLabel)).toBe(
      'Noviembre, te pasaste por $3,000.00, gastaste 115% del presupuesto, te pasaste $3,000',
    )
  })
})
