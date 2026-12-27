import type { Bounds } from '../../../core/geometry/rect'
import type { PrintLayout, PrintLayoutInput, PrintPaper } from '../../../core/print/pageLayout'
import type { ImageExportIssue, ImageExportSettings } from '../../../core/rendering/imageExport'
import type { LegendFontPreset } from '../../../shared/legend-fonts/registry'
import type { ExportSnapshot } from './exportSession'
import type { PrintArtwork } from './printPdf'
import { ImageExportFailure } from './svgImageExport'

/** Loaded when PDF is first chosen; only its types are used here, so none of it is in the first load. */
export type PrintPdfModule = Pick<typeof import('./printPdf'), 'preparePrintArtwork' | 'layoutPrintArtwork' | 'createPrintPdf'>

/** What a person chooses for a print. Kept apart from the SVG and PNG background, which has another meaning. */
export interface PrintOptions {
  readonly paper: PrintPaper
  readonly orientation: PrintLayoutInput['orientation']
  readonly whiteBackground: boolean
}
export const INITIAL_PRINT_OPTIONS: PrintOptions = { paper: 'a4', orientation: 'auto', whiteBackground: true }

export interface PrintPdfRequest extends PrintOptions {
  readonly revision: number
  /** The image settings; a print uses the group and legend ones. */
  readonly settings: ImageExportSettings
  readonly fontPreset: LegendFontPreset
}

export type PrintPdfFailure =
  | { readonly kind: 'load'; readonly detail: string }
  | { readonly kind: 'too-many-pages'; readonly pageCount: number; readonly maxPages: number }
  | { readonly kind: 'issues'; readonly issues: readonly ImageExportIssue[] }

export interface PrintPdfPreview {
  /** Object URL of the artwork's SVG, for an <img>. */
  readonly artworkUrl: string
  readonly artworkBounds: Bounds
  /** The artwork without the background around it. */
  readonly contentBounds: Bounds
  readonly layout: PrintLayout
}

export interface PrintPdfState {
  readonly phase: 'preparing' | 'making' | 'ready' | 'failed'
  /** The pages last laid out. It stays while the artwork is prepared again, so that the screen does not jump. */
  readonly preview?: PrintPdfPreview
  readonly progress?: { readonly page: number; readonly total: number }
  readonly failure?: PrintPdfFailure
  readonly result?: { readonly blob: Blob; readonly key: string }
}

/** What the artwork depends on. Another paper or orientation only needs the pages laid out again. */
function artworkKey({ revision, whiteBackground, settings, fontPreset }: PrintPdfRequest): string {
  return [revision, whiteBackground, settings.showGroups, settings.showLegends, settings.groupOpacity, fontPreset.id].join('|')
}

/** Identifies the PDF of a request: one made for another key must not be downloaded. */
export function printPdfKey(request: PrintPdfRequest): string {
  return [artworkKey(request), request.paper, request.orientation].join('|')
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

/** Prepares, lays out and makes the PDF of the latest request, giving up the work of earlier ones. */
export function createPrintPdfSession(publish: (state: PrintPdfState) => void,
  load: () => Promise<PrintPdfModule> = () => import('./printPdf')) {
  let state: PrintPdfState = { phase: 'preparing' }
  let request: PrintPdfRequest | undefined
  let getSnapshot: (() => ExportSnapshot) | undefined
  let prepared: { readonly module: PrintPdfModule; readonly artwork: PrintArtwork; readonly url: string } | undefined
  let preparing: AbortController | undefined
  let making: AbortController | undefined
  /** Settles when the PDF in the making has let go of its canvas, so that there is never a second one. */
  let lastMaking: Promise<void> = Promise.resolve()

  const update = (next: PrintPdfState) => { state = next; publish(next) }
  const fail = (failure: PrintPdfFailure, preview?: PrintPdfPreview) => update({ phase: 'failed', failure, preview })
  const failWith = (error: unknown, preview?: PrintPdfPreview) => fail({ kind: 'issues', issues: error instanceof ImageExportFailure
    ? error.issues : [{ severity: 'error', code: 'image.serialize_failed', path: 'pdf',
      message: `PDF generation failed: ${error instanceof Error ? error.message : 'Unexpected failure.'}` }] }, preview)
  const cancel = () => { preparing?.abort(); making?.abort() }

  const make = (current: PrintPdfRequest) => {
    making?.abort()
    const abort = making = new AbortController()
    const { module, artwork, url } = prepared!
    const laidOut = module.layoutPrintArtwork(artwork, current)
    if (laidOut.status !== 'ok') { fail({ kind: 'too-many-pages', pageCount: laidOut.pageCount, maxPages: laidOut.maxPages }); return }
    const { layout } = laidOut
    const preview = { artworkUrl: url, artworkBounds: artwork.bounds, contentBounds: artwork.content, layout }
    update({ phase: 'making', preview, progress: { page: 1, total: layout.pages.length } })
    const before = lastMaking
    const work = async () => {
      await before
      if (abort.signal.aborted) return
      try {
        const blob = await module.createPrintPdf(artwork, layout, { signal: abort.signal,
          onProgress: (page, total) => { if (!abort.signal.aborted) update({ phase: 'making', preview, progress: { page, total } }) } })
        if (!abort.signal.aborted) update({ phase: 'ready', preview, result: { blob, key: printPdfKey(current) } })
      } catch (error) {
        if (!abort.signal.aborted && !isAbort(error)) failWith(error, preview)
      }
    }
    lastMaking = work()
  }

  const prepare = async (current: PrintPdfRequest) => {
    cancel()
    const abort = preparing = new AbortController()
    const old = prepared
    prepared = undefined
    update({ phase: 'preparing', preview: state.preview })
    const release = () => { if (old) URL.revokeObjectURL(old.url) }
    let module: PrintPdfModule
    try {
      module = await load()
    } catch (error) {
      release()
      if (!abort.signal.aborted) fail({ kind: 'load', detail: error instanceof Error ? error.message : String(error) })
      return
    }
    try {
      if (abort.signal.aborted) return
      const artwork = await module.preparePrintArtwork(getSnapshot!().layout, { ...current.settings,
        background: current.whiteBackground ? 'transparent' : 'document' }, current.fontPreset, { signal: abort.signal })
      if (abort.signal.aborted) return
      prepared = { module, artwork, url: URL.createObjectURL(artwork.svg) }
      // The paper may have been changed meanwhile.
      make(request!)
    } catch (error) {
      if (!abort.signal.aborted && !isAbort(error)) failWith(error)
    } finally {
      release()
    }
  }

  return {
    getState: () => state,
    /** Safe to call with what is already shown or in the making: only a change starts work. */
    update(next: PrintPdfRequest, snapshot: () => ExportSnapshot) {
      const previous = request
      request = next
      getSnapshot = snapshot
      if (!previous || artworkKey(previous) !== artworkKey(next)) void prepare(next)
      else if (printPdfKey(previous) !== printPdfKey(next) && prepared) make(next)
    },
    retry() { if (request && state.phase === 'failed') void prepare(request) },
    /** Cancels and releases everything; update() starts anew. */
    stop() {
      cancel()
      if (prepared) URL.revokeObjectURL(prepared.url)
      prepared = undefined
      request = undefined
      // Its artwork URL is gone, so the last preview must not be shown again.
      update({ phase: 'preparing' })
    },
  }
}
