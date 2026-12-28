// What the scheduled notifications read, as an interface (tests use a fake)
// and its Supabase implementation. The function uses the service_role key,
// which bypasses RLS, so every query filters by user_id explicitly.

import type { SupabaseClient } from '@supabase/supabase-js'
import type { ChargeLike } from '../_shared/balances.ts'
import type { BudgetConfig, FixedCategoryLike, MonthlyTotal } from '../_shared/budget.ts'
import { monthOf } from '../_shared/dates.ts'

export interface CardAccount {
  id: string
  name: string
  statementDay: number
}

export interface CategoryRow extends FixedCategoryLike {
  is_refund: boolean
  /** System use (phase 7): 'debt_settlement' never counts in the budget. */
  role: 'loans' | 'debt_settlement' | null
}

export interface TxRow extends ChargeLike {
  category_id: string | null
  /** Parts of an income that count in another category, never a refund. */
  income_parts?: { amount_cents: number }[]
}

export interface NotifyData {
  /** Users with at least one push subscription. */
  usersWithDevices(): Promise<string[]>
  /** Active credit cards with a statement day. */
  creditCards(userId: string): Promise<CardAccount[]>
  /** Copies the latest configuration into the month if it has none (like the app). */
  ensureMonth(userId: string, month: string): Promise<void>
  budgetConfig(userId: string, month: string): Promise<BudgetConfig | null>
  /** monthly_totals rows of one budget month. */
  monthlyTotals(userId: string, month: string): Promise<MonthlyTotal[]>
  categories(userId: string): Promise<CategoryRow[]>
  /** Confirmed transactions dated in [from, to], optionally of one account. */
  confirmedTransactions(userId: string, from: string, to: string, accountId?: string): Promise<TxRow[]>
}

const firstDay = (month: string) => `${month}-01`

export function supabaseNotifyData(db: SupabaseClient): NotifyData {
  return {
    async usersWithDevices() {
      const { data, error } = await db.from('push_subscriptions').select('user_id')
      if (error) throw error
      return [...new Set(data.map((r) => r.user_id as string))]
    },

    async creditCards(userId) {
      const { data, error } = await db
        .from('accounts')
        .select('id, name, statement_day')
        .eq('user_id', userId)
        .eq('type', 'credit')
        .eq('archived', false)
        .not('statement_day', 'is', null)
      if (error) throw error
      return data.map((a) => ({ id: a.id, name: a.name, statementDay: a.statement_day }))
    },

    async ensureMonth(userId, month) {
      const { error } = await db.rpc('ensure_budget_month_for_user', {
        p_user: userId,
        p_month: firstDay(month),
      })
      if (error) throw error
    },

    async budgetConfig(userId, month) {
      const [monthRes, sourcesRes, limitsRes] = await Promise.all([
        db
          .from('budget_months')
          .select('savings_pct')
          .eq('user_id', userId)
          .eq('month', firstDay(month))
          .maybeSingle(),
        db
          .from('budget_income_sources')
          .select('name, amount_cents')
          .eq('user_id', userId)
          .eq('month', firstDay(month))
          .order('sort_order'),
        db
          .from('budget_category_limits')
          .select('category_id, limit_cents')
          .eq('user_id', userId)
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

    async monthlyTotals(userId, month) {
      const { data, error } = await db
        .from('monthly_totals')
        .select('month, type, account_id, category_id, total_cents')
        .eq('user_id', userId)
        .eq('month', firstDay(month))
      if (error) throw error
      return data.map((row) => ({
        month: monthOf(row.month),
        type: row.type,
        accountId: row.account_id,
        categoryId: row.category_id,
        totalCents: Number(row.total_cents ?? 0),
      }))
    },

    async categories(userId) {
      const { data, error } = await db
        .from('categories')
        .select('id, name, kind, is_fixed, is_refund, archived, sort_order, role')
        .eq('user_id', userId)
      if (error) throw error
      return data
    },

    async confirmedTransactions(userId, from, to, accountId) {
      let query = db
        .from('transactions')
        .select('type, amount_cents, status, account_id, occurred_on, category_id, income_parts')
        .eq('user_id', userId)
        .eq('status', 'confirmed')
        .gte('occurred_on', from)
        .lte('occurred_on', to)
      if (accountId) query = query.eq('account_id', accountId)
      const { data, error } = await query
      if (error) throw error
      return data
    },
  }
}
