import { useQuery } from '@tanstack/react-query'
import type { MonthlyTotal } from '../lib/budget'
import { currentMonth, monthOf } from '../lib/dates'
import { supabase } from '../lib/supabase'

// Under the transactions key so any transaction change refreshes the totals.
export const totalsKeys = {
  range: (fromMonth: string, toMonth: string) =>
    ['transactions', 'totals', fromMonth, toMonth] as const,
}

/**
 * Confirmed income and expense totals per month, account and category, from
 * the `monthly_totals` view, for months "YYYY-MM" in [fromMonth, toMonth].
 */
export function useMonthlyTotals(fromMonth: string, toMonth: string) {
  return useQuery({
    queryKey: totalsKeys.range(fromMonth, toMonth),
    queryFn: async (): Promise<MonthlyTotal[]> => {
      const { data, error } = await supabase
        .from('monthly_totals')
        .select('month, type, account_id, category_id, total_cents')
        .gte('month', `${fromMonth}-01`)
        .lte('month', `${toMonth}-01`)
      if (error) throw error
      return data.map((row) => ({
        month: monthOf(row.month!),
        type: row.type as MonthlyTotal['type'],
        accountId: row.account_id!,
        categoryId: row.category_id,
        totalCents: row.total_cents ?? 0,
      }))
    },
  })
}

/**
 * Where the month sheet's dots come from: `movements` goes by each
 * transaction's date (Movimientos), `budget` by the budget month it counts
 * for (Gráficas, from `monthly_totals`).
 */
export type MonthMarks = 'movements' | 'budget'

/**
 * Months of `year` ("YYYY-MM") with any confirmed movement, for the dots of
 * the month sheet. One small query (a single column, or the aggregated
 * view), only while `enabled`.
 */
export function useMonthsWithData(year: number, source: MonthMarks, enabled: boolean) {
  return useQuery({
    queryKey: [...totalsKeys.range(`${year}-01`, `${year}-12`), 'months', source] as const,
    enabled,
    staleTime: 60_000,
    queryFn: async (): Promise<ReadonlySet<string>> => {
      if (source === 'budget') {
        const { data, error } = await supabase
          .from('monthly_totals')
          .select('month')
          .gte('month', `${year}-01-01`)
          .lte('month', `${year}-12-01`)
        if (error) throw error
        return new Set(data.map((row) => monthOf(row.month!)))
      }
      const { data, error } = await supabase
        .from('transactions')
        .select('occurred_on')
        .eq('status', 'confirmed')
        .gte('occurred_on', `${year}-01-01`)
        .lte('occurred_on', `${year}-12-31`)
      if (error) throw error
      return new Set(data.map((row) => monthOf(row.occurred_on)))
    },
  })
}

/** Months the month steppers can show, "YYYY-MM"; `min` is undefined while it loads. */
export interface MonthRange {
  min?: string
  max: string
}

/**
 * The earliest of two months: of the oldest movement's date (any status) and
 * of the oldest budget month in `monthly_totals` (a January refund can count
 * for December). Null without movements.
 */
export function oldestMonth(oldestDate: string | null, oldestBudgetMonth: string | null): string | null {
  const months = [oldestDate, oldestBudgetMonth].filter((m): m is string => !!m).map(monthOf)
  return months.length ? months.reduce((a, b) => (a < b ? a : b)) : null
}

/**
 * Range of the month steppers: from the user's oldest movement month to the
 * current month (there are no future movements). The current month alone
 * without any movement.
 */
export function useMonthRange(): MonthRange {
  const max = currentMonth()
  const query = useQuery({
    queryKey: ['transactions', 'oldest-month'] as const,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<string | null> => {
      const [byDate, byBudget] = await Promise.all([
        supabase
          .from('transactions')
          .select('occurred_on')
          .order('occurred_on', { ascending: true })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('monthly_totals')
          .select('month')
          .order('month', { ascending: true })
          .limit(1)
          .maybeSingle(),
      ])
      if (byDate.error) throw byDate.error
      if (byBudget.error) throw byBudget.error
      return oldestMonth(byDate.data?.occurred_on ?? null, byBudget.data?.month ?? null)
    },
  })
  if (!query.isSuccess) return { max }
  const min = query.data && query.data < max ? query.data : max
  return { min, max }
}
