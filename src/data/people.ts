import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { monthRange } from '../lib/dates'
import { supabase } from '../lib/supabase'
import type { ExpenseShare } from '../features/people/linkCharge'
import type {
  DebtBalance,
  DebtDirection,
  DebtPayment,
  IncomePart,
  IOweKind,
  Person,
  PersonBalance,
  PersonSender,
  Transaction,
  TransactionInput,
} from '../lib/types'
import { accountKeys } from './accounts'
import { reviewKeys } from './review'
import { LAST_ACCOUNT_KEY, transactionKeys } from './transactions'

export const peopleKeys = {
  all: ['people'] as const,
  list: ['people', 'list'] as const,
  balances: ['people', 'balances'] as const,
  openDebts: ['people', 'open-debts'] as const,
  senders: ['people', 'senders'] as const,
  senderHistory: (key: string, exclude: string) =>
    ['people', 'sender-history', key, exclude] as const,
  person: (personId: string) => ['people', 'person', personId] as const,
  transaction: (transactionId: string) => ['people', 'transaction', transactionId] as const,
  linkable: (month: string) => ['people', 'linkable', month] as const,
}

/** Every person, active ones first, by name. */
export function usePeople() {
  return useQuery({
    queryKey: peopleKeys.list,
    queryFn: async (): Promise<Person[]> => {
      const { data, error } = await supabase
        .from('people')
        .select('*')
        .order('archived')
        .order('name')
      if (error) throw error
      return data
    },
  })
}

/** What each person owes you and what you owe them, pending. */
export function usePersonBalances() {
  return useQuery({
    queryKey: peopleKeys.balances,
    queryFn: async (): Promise<PersonBalance[]> => {
      const { data, error } = await supabase.from('person_balances').select('*')
      if (error) throw error
      return data as PersonBalance[]
    },
  })
}

/** Debts with something pending, of every person (quick entry and review). */
export function useOpenDebts() {
  return useQuery({
    queryKey: peopleKeys.openDebts,
    queryFn: async (): Promise<DebtBalance[]> => {
      const { data, error } = await supabase
        .from('debt_balances')
        .select('*')
        .gt('pending_cents', 0)
        .order('occurred_on')
        .order('created_at')
      if (error) throw error
      return data as DebtBalance[]
    },
  })
}

/** Remembered senders (SPEI merchants) and their person. */
export function usePersonSenders() {
  return useQuery({
    queryKey: peopleKeys.senders,
    queryFn: async (): Promise<PersonSender[]> => {
      const { data, error } = await supabase.from('person_senders').select('*').order('sender_key')
      if (error) throw error
      return data
    },
  })
}

/** A payment of a debt, with the movement that made it. */
export interface PaymentWithTransaction extends DebtPayment {
  transaction: Transaction | undefined
}

export interface PersonDebts {
  debts: DebtBalance[]
  /** Payments by debt id, oldest first. */
  payments: Map<string, PaymentWithTransaction[]>
  /** The expenses behind shares and the movements of payments, by id. */
  transactions: Map<string, Transaction>
}

/** All debts of a person, oldest first, with their payments and movements. */
export function usePersonDebts(personId: string | undefined) {
  return useQuery({
    queryKey: peopleKeys.person(personId ?? ''),
    enabled: Boolean(personId),
    queryFn: async (): Promise<PersonDebts> => {
      const { data, error } = await supabase
        .from('debt_balances')
        .select('*')
        .eq('person_id', personId!)
        .order('occurred_on')
        .order('created_at')
      if (error) throw error
      const debts = data as DebtBalance[]
      const payments = new Map<string, PaymentWithTransaction[]>()
      const transactions = new Map<string, Transaction>()
      if (debts.length === 0) return { debts, payments, transactions }

      const paid = await supabase
        .from('debt_payments')
        .select('*')
        .in(
          'debt_id',
          debts.map((d) => d.id),
        )
      if (paid.error) throw paid.error
      const txIds = [
        ...new Set([
          ...paid.data.map((p) => p.transaction_id),
          ...debts.map((d) => d.transaction_id).filter((id): id is string => Boolean(id)),
        ]),
      ]
      if (txIds.length > 0) {
        const txs = await supabase.from('transactions').select('*').in('id', txIds)
        if (txs.error) throw txs.error
        for (const t of txs.data as Transaction[]) transactions.set(t.id, t)
      }
      for (const p of paid.data) {
        const list = payments.get(p.debt_id) ?? []
        list.push({ ...p, transaction: transactions.get(p.transaction_id) })
        payments.set(p.debt_id, list)
      }
      for (const list of payments.values()) {
        list.sort((a, b) =>
          (a.transaction?.occurred_on ?? '').localeCompare(b.transaction?.occurred_on ?? ''),
        )
      }
      return { debts, payments, transactions }
    },
  })
}

export interface TransactionDebts {
  /** Who owes part of this expense. */
  shares: DebtBalance[]
  /** The debts this movement pays, and how much of each. */
  payments: DebtPayment[]
  /** Those debts, even if this payment settled them. */
  paidDebts: DebtBalance[]
}

/** Shares and payments of one movement (editing it). */
export function useTransactionDebts(transactionId: string | undefined) {
  return useQuery({
    queryKey: peopleKeys.transaction(transactionId ?? ''),
    enabled: Boolean(transactionId),
    queryFn: async (): Promise<TransactionDebts> => {
      const [shares, payments] = await Promise.all([
        supabase.from('debt_balances').select('*').eq('transaction_id', transactionId!),
        supabase.from('debt_payments').select('*').eq('transaction_id', transactionId!),
      ])
      if (shares.error) throw shares.error
      if (payments.error) throw payments.error
      let paidDebts: DebtBalance[] = []
      if (payments.data.length > 0) {
        const paid = await supabase
          .from('debt_balances')
          .select('*')
          .in(
            'id',
            payments.data.map((p) => p.debt_id),
          )
        if (paid.error) throw paid.error
        paidDebts = paid.data as DebtBalance[]
      }
      return { shares: shares.data as DebtBalance[], payments: payments.data, paidDebts }
    },
  })
}

export interface MonthExpensesWithDebts {
  /** Confirmed expenses of the month, newest first. */
  expenses: Transaction[]
  /** Every share owed on an expense (few: one person's app). */
  shares: ExpenseShare[]
  /** Movements that pay a debt. */
  paidTransactionIds: Set<string>
}

/** "Ligar un cargo": a month of expenses, with who owes part of them and which pay debts. */
export function useMonthExpensesWithDebts(month: string, enabled = true) {
  return useQuery({
    queryKey: peopleKeys.linkable(month),
    enabled,
    queryFn: async (): Promise<MonthExpensesWithDebts> => {
      const { start, end } = monthRange(month)
      const [expenses, shares, payments] = await Promise.all([
        supabase
          .from('transactions')
          .select('*')
          .eq('type', 'expense')
          .eq('status', 'confirmed')
          .gte('occurred_on', start)
          .lte('occurred_on', end)
          .order('occurred_on', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase
          .from('debt_balances')
          .select('transaction_id, person_id, amount_cents')
          .not('transaction_id', 'is', null),
        supabase.from('debt_payments').select('transaction_id'),
      ])
      if (expenses.error) throw expenses.error
      if (shares.error) throw shares.error
      if (payments.error) throw payments.error
      return {
        expenses: expenses.data as Transaction[],
        shares: shares.data as ExpenseShare[],
        paidTransactionIds: new Set(payments.data.map((p) => p.transaction_id)),
      }
    },
  })
}

/** Everything that may change when people, debts or payments change. */
export function useInvalidatePeople() {
  const queryClient = useQueryClient()
  return () => {
    queryClient.invalidateQueries({ queryKey: peopleKeys.all })
    queryClient.invalidateQueries({ queryKey: transactionKeys.all })
    queryClient.invalidateQueries({ queryKey: accountKeys.balances })
    queryClient.invalidateQueries({ queryKey: reviewKeys.all })
  }
}

export function useSavePerson() {
  const invalidate = useInvalidatePeople()
  return useMutation({
    mutationFn: async ({ id, name }: { id?: string; name: string }): Promise<string> => {
      const payload = { name: name.trim() }
      const { data, error } = id
        ? await supabase.from('people').update(payload).eq('id', id).select('id').single()
        : await supabase.from('people').insert(payload).select('id').single()
      if (error) throw error
      return data.id
    },
    onSuccess: invalidate,
  })
}

export function useSetPersonArchived() {
  const invalidate = useInvalidatePeople()
  return useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) => {
      const { error } = await supabase.from('people').update({ archived }).eq('id', id)
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

/**
 * How many confirmed movements of a sender (lower(trim(merchant))) pay no
 * debt, leaving out `excludeId` (the movement being linked).
 */
export function useSenderOtherMovements(key: string | null, excludeId: string | undefined) {
  return useQuery({
    queryKey: peopleKeys.senderHistory(key ?? '', excludeId ?? ''),
    enabled: Boolean(key),
    queryFn: async (): Promise<number> => {
      const { data, error } = await supabase.rpc('sender_other_movements', {
        p_sender_key: key ?? '',
        // NULL excludes nothing; the generated type does not know it may be NULL.
        p_exclude: (excludeId ?? null) as string,
      })
      if (error) throw error
      return data
    },
  })
}

export function useForgetSender() {
  const invalidate = useInvalidatePeople()
  return useMutation({
    mutationFn: async (senderKey: string) => {
      const { error } = await supabase.from('person_senders').delete().eq('sender_key', senderKey)
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

/** A debt noted by hand, without a movement behind it. */
export interface DebtInput {
  person_id: string
  direction: DebtDirection
  i_owe_kind: IOweKind | null
  amount_cents: number
  description: string | null
  occurred_on: string
  category_id: string | null
}

export function useSaveDebt() {
  const invalidate = useInvalidatePeople()
  return useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: DebtInput }) => {
      const { error } = id
        ? await supabase.from('debts').update(input).eq('id', id)
        : await supabase.from('debts').insert(input)
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

export function useDeleteDebt() {
  const invalidate = useInvalidatePeople()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('debts').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

/** Who owes part of an expense: [{person_id, amount_cents}]. */
export type ShareInput = { person_id: string; amount_cents: number }
/** Part of a movement that pays a debt. */
export type PaymentInput = { debt_id: string; amount_cents: number }

export interface SaveWithDebtsInput {
  /** Omitted for a new manual movement. */
  id?: string
  /** The movement's fields; on an update, only the keys given change. */
  fields: Partial<TransactionInput> & { status?: 'confirmed' }
  /** Replaces who owes part of the expense; undefined leaves them as they are. */
  shares?: ShareInput[]
  /** Replaces the debts the movement pays; undefined leaves them as they are. */
  payments?: PaymentInput[]
  /** Replaces the parts of the income that count in another category; undefined leaves them. */
  incomeParts?: IncomePart[]
  /** Only update while the movement has this status (confirming from review). */
  fromStatus?: 'pending_review'
  /** Remember the movement's sender for the person it pays ("Recordar esta cuenta"). */
  rememberSender?: boolean
}

/**
 * Saves a movement with its shares and payments in one write (the
 * save_transaction function). Used whenever a movement has or had debts.
 */
export function useSaveTransactionWithDebts() {
  const invalidate = useInvalidatePeople()
  return useMutation({
    mutationFn: async ({
      id,
      fields,
      shares,
      payments,
      incomeParts,
      fromStatus,
      rememberSender = false,
    }: SaveWithDebtsInput) => {
      const { data, error } = await supabase.rpc('save_transaction', {
        // NULL inserts; the generated type does not know the argument may be NULL.
        p_id: (id ?? null) as string,
        p_tx: fields,
        p_shares: shares,
        p_payments: payments,
        p_from_status: fromStatus,
        p_remember_sender: rememberSender,
        // Undefined is not sent, so a payment without parts needs nothing new.
        p_income_parts: incomeParts,
      })
      if (error) throw error
      if (!id && fields.account_id) localStorage.setItem(LAST_ACCOUNT_KEY, fields.account_id)
      return data
    },
    onSuccess: invalidate,
  })
}
