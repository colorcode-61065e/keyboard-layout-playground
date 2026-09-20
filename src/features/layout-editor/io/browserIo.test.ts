// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createClipboardWriter, downloadExportBlob, downloadExportText, exportMime } from './browserIo'

beforeEach(() => { vi.stubGlobal('isSecureContext', true) })
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers() })

describe('OS Clipboard text writer', () => {
  it('starts writeText immediately, never reads, and permits a later explicit retry', async () => {
    let resolve!: () => void
    const pending = new Promise<void>(done => { resolve = done })
    const writeText = vi.fn(() => pending)
    const read = vi.fn()
    Object.assign(navigator, { clipboard: { writeText, read, readText: read } })
    const writer = createClipboardWriter()
    const first = writer.write(' exact\ntext ')
    expect(writeText).toHaveBeenCalledWith(' exact\ntext ')
    expect(await writer.write('queued')).toEqual({ status: 'busy' })
    expect(writeText).toHaveBeenCalledTimes(1)
    resolve(); expect(await first).toEqual({ status: 'success' })
    expect(await writer.write('retry')).toEqual({ status: 'success' })
    expect(writeText).toHaveBeenCalledTimes(2)
    expect(read).not.toHaveBeenCalled()
  })

  it('distinguishes insecure/API-unavailable/rejected and does not auto-retry', async () => {
    const writeText = vi.fn(async () => { throw new Error('denied') })
    Object.assign(navigator, { clipboard: { writeText } })
    vi.stubGlobal('isSecureContext', false)
    expect(await createClipboardWriter().write('x')).toEqual({ status: 'unavailable' })
    expect(writeText).not.toHaveBeenCalled()
    vi.stubGlobal('isSecureContext', true)
    const writer = createClipboardWriter()
    expect(await writer.write('x')).toEqual({ status: 'failed', detail: 'denied' })
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(await writer.write('x')).toEqual({ status: 'failed', detail: 'denied' })
    expect(writeText).toHaveBeenCalledTimes(2)
  })
})

describe('Download helper', () => {
  it('downloads an existing image Blob without reconstructing it', () => {
    const source = new Blob(['<svg/>'], { type: 'image/svg+xml;charset=utf-8' })
    let received: Blob | undefined
    const anchor = document.createElement('a')
    vi.spyOn(anchor, 'click').mockImplementation(() => undefined)
    const result = downloadExportBlob(source, 'layout.svg', {
      createObjectURL: blob => { received = blob; return 'blob:image' }, revokeObjectURL: vi.fn(),
      createAnchor: () => anchor, append: value => document.body.append(value), defer: callback => callback(),
    })
    expect(result.ok && result.blob).toBe(source)
    expect(received).toBe(source)
    expect(anchor.download).toBe('layout.svg')
    expect(anchor.click).toHaveBeenCalledOnce()
  })

  it.each(['toml', 'kle'] as const)('uses the exact %s text, MIME and filename; revokes only on deferred cleanup', async format => {
    vi.useFakeTimers()
    const clicks: string[] = []
    const anchor = document.createElement('a')
    vi.spyOn(anchor, 'click').mockImplementation(() => { clicks.push(anchor.download) })
    const revoke = vi.fn()
    const urls: Blob[] = []
    const result = downloadExportText(' exact\ntext ', `日本語.${format === 'toml' ? 'toml' : 'json'}`, format, {
      createObjectURL: blob => { urls.push(blob); return 'blob:owned' }, revokeObjectURL: revoke,
      createAnchor: () => anchor, append: value => document.body.append(value),
      defer: callback => { setTimeout(callback, 0) },
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(clicks).toEqual([`日本語.${format === 'toml' ? 'toml' : 'json'}`])
    expect(urls).toEqual([result.blob])
    expect(result.blob.type).toBe(exportMime(format))
    expect(await result.blob.text()).toBe(' exact\ntext ')
    expect(revoke).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(revoke).toHaveBeenCalledWith('blob:owned')
    expect(anchor.isConnected).toBe(false)
  })

  it('reports create/click failure locally and still cleans created resources later', () => {
    vi.useFakeTimers()
    const anchor = document.createElement('a')
    vi.spyOn(anchor, 'click').mockImplementation(() => { throw new Error('blocked') })
    const revoke = vi.fn()
    const result = downloadExportText('x', 'x.toml', 'toml', {
      createObjectURL: () => 'blob:failed', revokeObjectURL: revoke, createAnchor: () => anchor,
      append: value => document.body.append(value), defer: callback => { setTimeout(callback, 0) },
    })
    expect(result).toEqual({ ok: false, message: 'blocked' })
    expect(anchor.isConnected).toBe(false)
    expect(revoke).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(revoke).toHaveBeenCalledWith('blob:failed')
  })
})
