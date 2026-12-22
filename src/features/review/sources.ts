import type { ReviewTransaction, TransactionSource } from '../../lib/types'

export const SOURCE_LABELS: Record<TransactionSource, string> = {
  gmail: 'Correo',
  wallet: 'Wallet',
  notification: 'Notificación',
}

/**
 * Where a movement arrived from, in arrival order: "Correo", "Wallet · Correo".
 * Null for one entered by hand that nothing else reported.
 */
export function sourcesText(t: Pick<ReviewTransaction, 'source' | 'sources'>): string | null {
  const list = t.sources.length > 0 ? t.sources : t.source in SOURCE_LABELS ? [t.source] : []
  const labels = [...new Set(list as TransactionSource[])].map((s) => SOURCE_LABELS[s])
  return labels.length > 0 ? labels.join(' · ') : null
}
