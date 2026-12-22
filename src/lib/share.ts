/** What happened to a text the person tried to send. */
export type ShareOutcome = 'shared' | 'cancelled' | 'copied' | 'failed'

/**
 * Opens the system share sheet (WhatsApp, Mensajes…) with `text`. Without one,
 * or when it fails for any reason but the person closing it, the text goes to
 * the clipboard instead. Call it straight from a tap: Safari only opens the
 * share sheet in answer to one.
 */
export async function shareOrCopy(text: string): Promise<ShareOutcome> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
    }
  }
  return (await copyText(text)) ? 'copied' : 'failed'
}

/** Copies `text` to the clipboard; false if it could not. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Older Safari, or no permission: copy through a hidden text area.
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.append(area)
    area.select()
    try {
      return document.execCommand('copy')
    } catch {
      return false
    } finally {
      area.remove()
    }
  }
}
