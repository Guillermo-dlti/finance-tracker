import { authErrorMessage } from '../auth/authErrors'

interface PostgrestErrorLike {
  code?: string
  message?: string
  details?: string
}

/** Maps a Supabase / Postgres error to a user-facing message in Spanish (MX). */
export function dbErrorMessage(error: unknown): string {
  const e = (error ?? {}) as PostgrestErrorLike
  const text = `${e.message ?? ''} ${e.details ?? ''}`

  if (e.code === '23505') {
    if (/last_four/.test(text)) return 'Esa terminación ya está en otra cuenta.'
    if (/categories_user_kind_name/.test(text)) return 'Ya tienes una categoría con ese nombre.'
    return 'Ese registro ya existe.'
  }
  if (e.code === '23503') {
    return 'No se puede borrar porque tiene movimientos. Archívalo en su lugar.'
  }
  if (e.code === '23514') {
    if (/budget_category_limits_category_kind|budget limits require/.test(text)) {
      return 'Los límites solo van en categorías de gasto.'
    }
    if (/transactions_budget_month_check/.test(text)) {
      return 'El mes de presupuesto debe ser el de la fecha o uno junto a él.'
    }
    if (/covers_requires_refund|only refunds can cover/.test(text)) {
      return 'Solo un reembolso puede cubrir un gasto.'
    }
    if (/covers_expense_category|covered category must be/.test(text)) {
      return 'El reembolso debe cubrir una categoría de gasto.'
    }
    if (/categories_refund_only_income/.test(text)) {
      return 'Solo las categorías de ingreso pueden ser reembolso.'
    }
    if (/category_kind|does not match/.test(text)) {
      return 'La categoría no corresponde al tipo de movimiento.'
    }
    return 'Revisa los datos: hay un valor que no es válido.'
  }
  if (e.code === '42501' || /row-level security/.test(text)) {
    return 'Tu sesión expiró. Vuelve a iniciar sesión.'
  }
  return authErrorMessage(error)
}
