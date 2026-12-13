import { useMemo, useState } from 'react'
import { looksLikeHtml, htmlToText } from '../../../supabase/functions/import-email/htmlToText.ts'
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
  const [showHtml, setShowHtml] = useState(false)
  const date = item.received_at ?? item.created_at

  // Emails without a text part arrive as HTML: show the text the parser read.
  const isHtml = item.body ? looksLikeHtml(item.body) : false
  const text = useMemo(
    () => (item.body && isHtml ? htmlToText(item.body) : item.body),
    [item.body, isHtml],
  )
  const shown = isHtml && showHtml ? item.body : text

  async function copy() {
    if (!shown) return
    try {
      await navigator.clipboard.writeText(`Asunto: ${item.subject ?? ''}\n\n${shown}`)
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
          {isHtml && (
            <button
              type="button"
              className="button button--link import-error__toggle"
              onClick={() => {
                setShowHtml((value) => !value)
                setCopied(false)
              }}
            >
              {showHtml ? 'Ver texto convertido' : 'Ver HTML original'}
            </button>
          )}
          <pre className="import-error__body">{shown}</pre>
        </details>
      )}

      <div className="review-card__actions">
        {item.body && (
          <button type="button" className="button button--secondary" onClick={copy}>
            {copied ? 'Copiado' : isHtml && showHtml ? 'Copiar HTML' : 'Copiar texto'}
          </button>
        )}
        <button type="button" className="button button--secondary" disabled={busy} onClick={onResolve}>
          Marcar como resuelto
        </button>
      </div>
    </li>
  )
}
