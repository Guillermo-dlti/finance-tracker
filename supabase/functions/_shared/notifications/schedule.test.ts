import { describe, expect, it } from 'vitest'
import { dueJobs, isCutDate, mexicoCityTime, type LocalTime } from './schedule.ts'

const at = (date: string, hour: number, weekday: number): LocalTime => ({ date, hour, weekday })
const kinds = (now: LocalTime, cards = [] as { accountId: string; statementDay: number }[]) =>
  dueJobs(now, cards).map((j) => j.kind)

describe('mexicoCityTime', () => {
  it('converts UTC to Mexico City (UTC−6, no daylight saving)', () => {
    // 2026-12-14 01:30 UTC is still Sunday the 13th at 19:30 in Mexico City.
    expect(mexicoCityTime(new Date('2026-12-14T01:30:00Z'))).toEqual({
      date: '2026-12-13',
      hour: 19,
      weekday: 0,
    })
    expect(mexicoCityTime(new Date('2026-07-01T06:00:00Z'))).toEqual({
      date: '2026-07-01',
      hour: 0,
      weekday: 3,
    })
  })

  it('crosses the new year in local time', () => {
    expect(mexicoCityTime(new Date('2027-01-01T05:59:00Z')).date).toBe('2026-12-31')
    expect(mexicoCityTime(new Date('2027-01-01T15:00:00Z'))).toEqual({
      date: '2027-01-01',
      hour: 9,
      weekday: 5,
    })
  })
})

describe('isCutDate', () => {
  it('cuts on the statement day', () => {
    expect(isCutDate('2026-12-04', 4)).toBe(true)
    expect(isCutDate('2026-12-05', 4)).toBe(false)
  })

  it('cuts on the last day of a short month', () => {
    expect(isCutDate('2027-02-28', 31)).toBe(true)
    expect(isCutDate('2028-02-29', 30)).toBe(true)
    expect(isCutDate('2027-03-30', 31)).toBe(false)
    expect(isCutDate('2027-03-31', 31)).toBe(true)
  })
})

describe('dueJobs', () => {
  it('checks the budget from 8:00 to 21:59 only', () => {
    expect(kinds(at('2026-12-15', 7, 2))).toEqual([])
    expect(kinds(at('2026-12-15', 8, 2))).toEqual(['budget'])
    expect(kinds(at('2026-12-15', 21, 2))).toEqual(['budget'])
    expect(kinds(at('2026-12-15', 22, 2))).toEqual([])
    expect(kinds(at('2026-12-15', 3, 2))).toEqual([])
  })

  it('sends the weekly summary on Sunday from 18:00, for Monday–Sunday', () => {
    expect(kinds(at('2026-12-13', 17, 0))).toEqual(['budget'])
    expect(dueJobs(at('2026-12-13', 18, 0), [])).toContainEqual({
      kind: 'weekly',
      weekStart: '2026-12-07',
      weekEnd: '2026-12-13',
    })
    expect(kinds(at('2026-12-13', 22, 0))).toEqual([])
    expect(kinds(at('2026-12-12', 18, 6))).toEqual(['budget'])
  })

  it('announces the month on day 1 from 9:00, also in January', () => {
    expect(kinds(at('2027-01-01', 8, 5))).toEqual(['budget'])
    expect(dueJobs(at('2027-01-01', 9, 5), [])).toContainEqual({
      kind: 'month_start',
      month: '2027-01',
    })
  })

  const card = { accountId: 'card-1', statementDay: 4 }

  it('reminds the cut the evening before', () => {
    expect(kinds(at('2026-12-03', 18, 4), [card])).toEqual(['budget'])
    expect(dueJobs(at('2026-12-03', 19, 4), [card])).toContainEqual({
      kind: 'card_cut',
      accountId: 'card-1',
      statementDay: 4,
      cutDate: '2026-12-04',
    })
    expect(kinds(at('2026-12-04', 19, 5), [card])).toEqual(['budget'])
  })

  it('reminds the payment the day after the cut, from 9:00', () => {
    expect(kinds(at('2026-12-05', 8, 6), [card])).toEqual(['budget'])
    expect(dueJobs(at('2026-12-05', 9, 6), [card])).toContainEqual({
      kind: 'card_payment',
      accountId: 'card-1',
      statementDay: 4,
      cutDate: '2026-12-04',
    })
  })

  it('handles a statement day past the end of the month', () => {
    const late = { accountId: 'card-2', statementDay: 31 }
    // February 2027 cuts on the 28th: the eve is the 27th, payment March 1st.
    expect(kinds(at('2027-02-27', 19, 6), [late])).toContain('card_cut')
    expect(dueJobs(at('2027-03-01', 9, 1), [late])).toContainEqual({
      kind: 'card_payment',
      accountId: 'card-2',
      statementDay: 31,
      cutDate: '2027-02-28',
    })
  })
})
