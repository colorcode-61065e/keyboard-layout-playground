import type { ExportFormat } from './exportSession'

export interface ClipboardWriteResult {
  readonly status: 'success' | 'busy' | 'unavailable' | 'failed'
  readonly detail?: string
}

function errorDetail(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

/** One writer per Editor instance. The API call starts synchronously in the activation handler. */
export function createClipboardWriter() {
  let pending = false
  return {
    isPending: () => pending,
    write(text: string): Promise<ClipboardWriteResult> {
      if (pending) return Promise.resolve({ status: 'busy' })
      if (globalThis.isSecureContext !== true || typeof navigator === 'undefined'
        || typeof navigator.clipboard?.writeText !== 'function') return Promise.resolve({ status: 'unavailable' })
      pending = true
      let request: Promise<void>
      try { request = navigator.clipboard.writeText(text) }
      catch (error) { pending = false; return Promise.resolve({ status: 'failed', detail: errorDetail(error, 'Unexpected clipboard failure.') }) }
      return Promise.resolve(request).then(() => ({ status: 'success' as const }), error =>
        ({ status: 'failed' as const, detail: errorDetail(error, 'Unexpected clipboard failure.') }))
        .finally(() => { pending = false })
    },
  }
}

export function exportMime(format: ExportFormat): string {
  return format === 'toml' ? 'text/plain;charset=utf-8' : 'application/json;charset=utf-8'
}

interface DownloadEnvironment {
  readonly createObjectURL: (blob: Blob) => string
  readonly revokeObjectURL: (url: string) => void
  readonly createAnchor: () => HTMLAnchorElement
  readonly append: (anchor: HTMLAnchorElement) => void
  readonly defer: (callback: () => void) => void
}

function browserDownloadEnvironment(): DownloadEnvironment {
  return {
    createObjectURL: blob => URL.createObjectURL(blob),
    revokeObjectURL: url => URL.revokeObjectURL(url),
    createAnchor: () => document.createElement('a'),
    append: anchor => document.body.append(anchor),
    defer: callback => { window.setTimeout(callback, 0) },
  }
}

/** The URL is revoked on a later task so the browser can consume the initiated download first. */
export function downloadExportText(text: string, filename: string, format: ExportFormat,
  environment: DownloadEnvironment = browserDownloadEnvironment()): { ok: true; blob: Blob } | { ok: false; message: string } {
  const blob = new Blob([text], { type: exportMime(format), endings: 'transparent' })
  return downloadExportBlob(blob, filename, environment)
}

/** Owns a fresh URL for this click; preview URLs have an independent lifetime. */
export function downloadExportBlob(blob: Blob, filename: string,
  environment: DownloadEnvironment = browserDownloadEnvironment()): { ok: true; blob: Blob } | { ok: false; message: string } {
  let url: string | undefined
  let anchor: HTMLAnchorElement | undefined
  try {
    url = environment.createObjectURL(blob)
    anchor = environment.createAnchor()
    anchor.href = url
    anchor.download = filename
    environment.append(anchor)
    anchor.click()
    anchor.remove()
    const ownedUrl = url
    environment.defer(() => environment.revokeObjectURL(ownedUrl))
    return { ok: true, blob }
  } catch (error) {
    anchor?.remove()
    if (url !== undefined) {
      const ownedUrl = url
      environment.defer(() => environment.revokeObjectURL(ownedUrl))
    }
    return { ok: false, message: error instanceof Error ? error.message : 'Unexpected download failure.' }
  }
}
