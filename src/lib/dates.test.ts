import { describe, expect, it } from 'vitest'
import {
  addDays,
  addMonths,
  autoBudgetMonth,
  budgetMonthOptions,
  creditPeriod,
  daysLeftInMonth,
  formatDayHeading,
  monthRange,
  previousCreditPeriod,
  todayLocal,
} from './dates'

describe('todayLocal', () => {
  it('uses the local calendar date, not UTC', () => {
    // 23:30 local time on Dec 31; in UTC-6 this is already Jan 1 in UTC.
    const lateNight = new Date(2026, 11, 31, 23, 30)
    expect(todayLocal(lateNight)).toBe('2026-12-31')
  })

  it('pads month and day', () => {
    expect(todayLocal(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05')
  })
})

describe('monthRange', () => {
  it.each([
    ['2026-12', '2026-12-01', '2026-12-31'],
    ['2027-02', '2027-02-01', '2027-02-28'],
    ['2028-02', '2028-02-01', '2028-02-29'],
    ['2026-04', '2026-04-01', '2026-04-30'],
  ])('%s', (month, start, end) => {
    expect(monthRange(month)).toEqual({ start, end })
  })
})

describe('addDays', () => {
  it('crosses month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
  })
})

describe('creditPeriod (statement day 4)', () => {
  it.each([
    // today, current start, current end, previous start, previous end
    ['2026-12-12', '2026-12-05', '2027-01-04', '2026-11-05', '2026-12-04'],
    ['2026-12-05', '2026-12-05', '2027-01-04', '2026-11-05', '2026-12-04'],
    ['2026-12-04', '2026-11-05', '2026-12-04', '2026-10-05', '2026-11-04'],
    ['2026-12-01', '2026-11-05', '2026-12-04', '2026-10-05', '2026-11-04'],
    ['2027-01-02', '2026-12-05', '2027-01-04', '2026-11-05', '2026-12-04'],
  ])('today %s', (today, curStart, curEnd, prevStart, prevEnd) => {
    expect(creditPeriod(today, 4)).toEqual({ start: curStart, end: curEnd })
    expect(previousCreditPeriod(today, 4)).toEqual({ start: prevStart, end: prevEnd })
  })
})

describe('creditPeriod with a statement day past short months', () => {
  it('closes on the last day of February when the day is 31', () => {
    expect(creditPeriod('2027-02-15', 31)).toEqual({ start: '2027-02-01', end: '2027-02-28' })
    expect(creditPeriod('2027-03-01', 31)).toEqual({ start: '2027-03-01', end: '2027-03-31' })
    expect(previousCreditPeriod('2027-03-01', 31)).toEqual({
      start: '2027-02-01',
      end: '2027-02-28',
    })
  })

  it('handles day 30 around February', () => {
    expect(creditPeriod('2027-02-28', 30)).toEqual({ start: '2027-01-31', end: '2027-02-28' })
    expect(creditPeriod('2027-03-10', 30)).toEqual({ start: '2027-03-01', end: '2027-03-30' })
  })
})

describe('formatDayHeading', () => {
  it('uses Hoy / Ayer', () => {
    expect(formatDayHeading('2026-12-12', '2026-12-12')).toBe('Hoy')
    expect(formatDayHeading('2026-12-11', '2026-12-12')).toBe('Ayer')
    expect(formatDayHeading('2026-12-10', '2026-12-12')).toMatch(/^Jueves, 10 de diciembre$/)
  })
})

describe('addMonths', () => {
  it.each([
    ['2026-12', 1, '2027-01'],
    ['2027-01', -1, '2026-12'],
    ['2026-12', -5, '2026-07'],
    ['2026-03', 0, '2026-03'],
    ['2026-01', -13, '2024-12'],
  ])('%s %+d → %s', (month, n, expected) => {
    expect(addMonths(month, n)).toBe(expected)
  })
})

describe('daysLeftInMonth', () => {
  it.each([
    ['2026-12-01', 31],
    ['2026-12-13', 19],
    ['2026-12-31', 1],
    ['2027-02-28', 1],
    ['2028-02-28', 2],
  ])('%s → %d', (today, expected) => {
    expect(daysLeftInMonth(today)).toBe(expected)
  })
})

// Same cases as supabase/tests/database/budget_month_refunds.test.sql.
describe('autoBudgetMonth', () => {
  it.each([
    ['2026-12-26', 'income', false, '2026-12'],
    ['2026-12-27', 'income', false, '2027-01'],
    ['2026-12-31', 'income', false, '2027-01'],
    ['2027-02-24', 'income', false, '2027-03'],
    ['2027-02-23', 'income', false, '2027-02'],
    ['2026-12-29', 'income', true, '2026-12'],
    ['2026-12-31', 'expense', false, '2026-12'],
  ] as const)('%s %s refund=%s → %s', (date, type, isRefund, expected) => {
    expect(autoBudgetMonth(date, type, isRefund)).toBe(expected)
  })
})

describe('budgetMonthOptions', () => {
  it('offers this month and the next for incomes', () => {
    expect(budgetMonthOptions('2026-12-30', false)).toEqual(['2026-12', '2027-01'])
  })

  it('offers the previous month and this one for refunds', () => {
    expect(budgetMonthOptions('2027-01-03', true)).toEqual(['2026-12', '2027-01'])
  })
})
