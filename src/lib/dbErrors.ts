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

  // The app is newer than the database: save_transaction does not take parts yet.
  if (e.code === 'PGRST202' && /save_transaction/.test(text)) {
    return 'No se guardó: falta actualizar la base de datos para separar este pago en partes.'
  }

  const debt = debtErrorMessage(e.code, text)
  if (debt) return debt

  if (e.code === '23505') {
    if (/last_four/.test(text)) return 'Esa terminación ya está en otra cuenta.'
    if (/categories_user_kind_name/.test(text)) return 'Ya tienes una categoría con ese nombre.'
    if (/people_user_name_key/.test(text)) return 'Ya tienes una persona con ese nombre.'
    if (/wallet_cards_user_card_key/.test(text)) return 'Esa tarjeta ya tiene una cuenta.'
    return 'Ese registro ya existe.'
  }
  if (e.code === '23503') {
    if (/used in an income part/.test(text)) {
      return 'No se puede borrar porque está en el sobrante de un pago. Archívala en su lugar.'
    }
    if (/used in a refund split/.test(text)) {
      return 'No se puede borrar porque está en el reparto de un reembolso. Archívala en su lugar.'
    }
    if (/split category does not exist/.test(text)) return 'Una categoría del reparto ya no existe.'
    return 'No se puede borrar porque tiene movimientos. Archívalo en su lugar.'
  }
  if (e.code === '23514') {
    if (/api_tokens_active_limit|too many active tokens/.test(text)) {
      return 'Ya tienes 20 tokens activos. Revoca alguno antes de crear otro.'
    }
    if (/api_tokens_label_length|wallet_cards_name_length/.test(text)) return 'Escribe un nombre.'
    if (/transactions_account_required/.test(text)) return 'Elige una cuenta.'
    if (/budget_category_limits_category_kind|budget limits require/.test(text)) {
      return 'Los límites solo van en categorías de gasto.'
    }
    if (/transactions_budget_month_check|budget month of an income part/.test(text)) {
      return 'El mes de presupuesto debe ser el de la fecha o uno junto a él.'
    }
    if (/income part/.test(text)) {
      return 'Revisa el sobrante: necesita una categoría de ingreso y un monto menor al del pago.'
    }
    if (/refund_splits_requires_refund|only refunds can be split/.test(text)) {
      return 'Solo un reembolso se puede repartir entre categorías.'
    }
    if (/refund_splits_expense|split into expense/.test(text)) {
      return 'El reembolso solo se reparte entre categorías de gasto.'
    }
    if (/refund_splits_total|more than the refund/.test(text)) {
      return 'Repartiste más que el monto del reembolso.'
    }
    if (/split|refund/.test(text)) {
      return 'Revisa el reparto del reembolso: cada parte necesita categoría y monto.'
    }
    if (/categories_fixed_only_expense/.test(text)) {
      return 'Solo las categorías de gasto pueden ser fijas.'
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

/**
 * People and debts (phase 7). The database raises these with fixed English
 * texts (see the people_and_debts migration); PostgREST does not send the
 * constraint name of a raised error, so the text is what is matched.
 */
function debtErrorMessage(code: string | undefined, text: string): string | null {
  if (code === 'P0002') return 'Este movimiento ya no está por revisar.'
  if (code === '23503') {
    if (/system category/.test(text)) return 'Esta categoría es del sistema: no se puede borrar.'
    if (/payments from people/.test(text)) {
      return 'Este gasto tiene pagos de personas ligados. Quita primero esos pagos.'
    }
    if (/share that has payments/.test(text)) {
      return 'Esa persona ya te pagó parte de este gasto: no se puede quitar.'
    }
    if (/debt_payments_debt_fk/.test(text)) return 'Esta deuda tiene pagos. Quita primero esos pagos.'
    if (/debts_person_fk|person_senders_person_fk/.test(text)) return 'Esa persona ya no existe.'
    return null
  }
  if (code !== '23514') return null
  if (/role of a category/.test(text)) return 'Esta categoría es del sistema: no se puede cambiar su uso.'
  if (/debts_shape/.test(text)) return 'Elige qué fue: un gasto tuyo o dinero que te prestaron.'
  if (/regular expense category/.test(text)) return 'Elige una categoría de gasto.'
  if (/share must belong|people owe part of this expense/.test(text)) {
    return 'Solo un gasto confirmado puede tener personas que te deben.'
  }
  if (/people owe more/.test(text)) return 'Lo que te deben pasa del monto del gasto.'
  if (/debt is paid more/.test(text)) {
    return 'Una deuda no puede quedar por debajo de lo ya pagado ni pagarse de más.'
  }
  if (/parts of the payment do not match/.test(text)) {
    return 'Las partes del pago no cuadran con las deudas que paga. Ábrelo y revisa el reparto.'
  }
  if (/movement pays more/.test(text)) return 'El pago de deudas pasa del monto del movimiento.'
  if (/kind of debt it pays|keeps its type and status/.test(text)) {
    return 'El movimiento no corresponde a la deuda que paga: revisa su tipo y su categoría.'
  }
  if (/only confirmed movements pay debts/.test(text)) {
    return 'Solo un movimiento confirmado puede pagar una deuda.'
  }
  if (/keeps its person and kind/.test(text)) {
    return 'Una deuda con pagos no cambia de persona ni de tipo.'
  }
  if (/people_name_length/.test(text)) return 'Escribe un nombre de hasta 80 caracteres.'
  return null
}
