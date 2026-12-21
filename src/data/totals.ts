import { useQuery } from '@tanstack/react-query'
import type { MonthlyTotal } from '../lib/budget'
import { monthOf } from '../lib/dates'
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
