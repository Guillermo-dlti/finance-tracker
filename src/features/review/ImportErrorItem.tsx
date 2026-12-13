import { useState } from 'react'
import type { ImportError } from '../../data/review'

const STATUS_LABELS: Record<string, string> = {
  unrecognized: 'Formato no reconocido',
  no_account: 'Sin cuenta para la terminación',
}

const dateFormatter = new Intl.DateTimeFormat('es-MX', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
})

interface ImportErrorItemProps {
  item: ImportError
  busy?: boolean
  onResolve: () => void
}

/** An email the importer could not read, with its text to fix the parser. */
export function ImportErrorItem({ item, busy = false, onResolve }: ImportErrorItemProps) {
  const [copied, setCopied] = useState(false)
  const date = item.received_at ?? item.created_at

  async function copy() {
    if (!item.body) return
    try {
      await navigator.clipboard.writeText(`Asunto: ${item.subject ?? ''}\n\n${item.body}`)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <li className="import-error">
      <div className="import-error__text">
        <span className="review-card__title">{item.subject || 'Sin asunto'}</span>
        <span className="review-card__subtitle">
          {dateFormatter.format(new Date(date))} · {STATUS_LABELS[item.status] ?? item.status}
        </span>
        {item.error && <span className="field__hint">{item.error}</span>}
      </div>

      {item.body && (
        <details className="import-error__details">
          <summary>Ver texto recibido</summary>
          <pre className="import-error__body">{item.body}</pre>
        </details>
      )}

      <div className="review-card__actions">
        {item.body && (
          <button type="button" className="button button--secondary" onClick={copy}>
            {copied ? 'Copiado' : 'Copiar texto'}
          </button>
        )}
        <button type="button" className="button button--secondary" disabled={busy} onClick={onResolve}>
          Marcar como resuelto
        </button>
      </div>
    </li>
  )
}
