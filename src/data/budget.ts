import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { BudgetConfig, CategoryLimit, IncomeSource } from '../lib/budget'
import { currentMonth, monthOf } from '../lib/dates'
import { supabase } from '../lib/supabase'

export const budgetKeys = {
  all: ['budget'] as const,
  month: (month: string) => ['budget', 'month', month] as const,
  year: (year: number) => ['budget', 'year', year] as const,
}

const firstDay = (month: string) => `${month}-01`

/**
 * A month's budget configuration, or null when it has none. For the current
 * month it first copies the latest earlier configuration if the month has
 * none yet (ensure_budget_month is idempotent). Past months are never copied
 * into, so changing a configuration never alters them.
 */
export function useBudgetMonth(month: string) {
  return useQuery({
    queryKey: budgetKeys.month(month),
    queryFn: async (): Promise<BudgetConfig | null> => {
      if (month === currentMonth()) {
        const { error } = await supabase.rpc('ensure_budget_month', { p_month: firstDay(month) })
        if (error) throw error
      }
      const [monthRes, sourcesRes, limitsRes] = await Promise.all([
        supabase.from('budget_months').select('savings_pct').eq('month', firstDay(month)).maybeSingle(),
        supabase
          .from('budget_income_sources')
          .select('name, amount_cents')
          .eq('month', firstDay(month))
          .order('sort_order'),
        supabase
          .from('budget_category_limits')
          .select('category_id, limit_cents')
          .eq('month', firstDay(month)),
      ])
      if (monthRes.error) throw monthRes.error
      if (sourcesRes.error) throw sourcesRes.error
      if (limitsRes.error) throw limitsRes.error
      if (!monthRes.data) return null
      return {
        month,
        savingsPct: monthRes.data.savings_pct,
        sources: sourcesRes.data.map((s) => ({ name: s.name, amountCents: s.amount_cents })),
        limits: limitsRes.data.map((l) => ({ categoryId: l.category_id, limitCents: l.limit_cents })),
      }
    },
  })
}

/** Configured months of a year with their income sources (no limits), for the year view. */
export function useBudgetYear(year: number) {
  return useQuery({
    queryKey: budgetKeys.year(year),
    queryFn: async (): Promise<BudgetConfig[]> => {
      const from = `${year}-01-01`
      const to = `${year}-12-01`
      const [monthsRes, sourcesRes] = await Promise.all([
        supabase.from('budget_months').select('month, savings_pct').gte('month', from).lte('month', to),
        supabase
          .from('budget_income_sources')
          .select('month, name, amount_cents')
          .gte('month', from)
          .lte('month', to),
      ])
      if (monthsRes.error) throw monthsRes.error
      if (sourcesRes.error) throw sourcesRes.error
      return monthsRes.data.map((m) => ({
        month: monthOf(m.month),
        savingsPct: m.savings_pct,
        sources: sourcesRes.data
          .filter((s) => s.month === m.month)
          .map((s) => ({ name: s.name, amountCents: s.amount_cents })),
        limits: [],
      }))
    },
  })
}

export interface BudgetMonthInput {
  month: string
  savingsPct: number
  sources: IncomeSource[]
  limits: CategoryLimit[]
}

/** Saves a month's whole configuration at once (save_budget_month replaces sources and limits). */
export function useSaveBudgetMonth() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: BudgetMonthInput) => {
      const { error } = await supabase.rpc('save_budget_month', {
        p_month: firstDay(input.month),
        p_savings_pct: input.savingsPct,
        p_sources: input.sources.map((s) => ({ name: s.name.trim(), amount_cents: s.amountCents })),
        p_limits: input.limits.map((l) => ({
          category_id: l.categoryId,
          limit_cents: l.limitCents,
        })),
      })
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: budgetKeys.all })
    },
  })
}
