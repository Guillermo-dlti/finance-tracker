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
