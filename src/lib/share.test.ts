import { afterEach, describe, expect, it, vi } from 'vitest'
import { shareOrCopy } from './share'

function stubNavigator(share: unknown, writeText: (text: string) => Promise<void>) {
  vi.stubGlobal('navigator', { ...navigator, share, clipboard: { writeText } })
}

describe('shareOrCopy', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('opens the share sheet with the text', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    const writeText = vi.fn().mockResolvedValue(undefined)
    stubNavigator(share, writeText)
    await expect(shareOrCopy('Hola')).resolves.toBe('shared')
    expect(share).toHaveBeenCalledWith({ text: 'Hola' })
    expect(writeText).not.toHaveBeenCalled()
  })

  it('does nothing more when the person closes the sheet', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    stubNavigator(vi.fn().mockRejectedValue(new DOMException('cerrada', 'AbortError')), writeText)
    await expect(shareOrCopy('Hola')).resolves.toBe('cancelled')
    expect(writeText).not.toHaveBeenCalled()
  })

  it('copies when sharing fails for another reason', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    stubNavigator(vi.fn().mockRejectedValue(new DOMException('no', 'NotAllowedError')), writeText)
    await expect(shareOrCopy('Hola')).resolves.toBe('copied')
    expect(writeText).toHaveBeenCalledWith('Hola')
  })

  it('copies when there is no share sheet', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    stubNavigator(undefined, writeText)
    await expect(shareOrCopy('Hola')).resolves.toBe('copied')
    expect(writeText).toHaveBeenCalledWith('Hola')
  })

  it('says so when it cannot copy either', async () => {
    stubNavigator(undefined, vi.fn().mockRejectedValue(new Error('denied')))
    document.execCommand = vi.fn().mockReturnValue(false)
    await expect(shareOrCopy('Hola')).resolves.toBe('failed')
  })
})
