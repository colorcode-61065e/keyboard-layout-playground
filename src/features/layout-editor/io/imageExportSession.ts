import type { KeyboardLayout } from '../../../core/model/layout'
import { imageSettingsIdentity, imageUsesLegendFont, legendFontIdentity, pngLegendRenderMethod } from '../../../core/rendering/imageExport'
import type { ImageExportIssue, DeskPngWidth, ImageExportSettings, PngDpi } from '../../../core/rendering/imageExport'
import type { LegendFontRenderSpec } from '../../../core/rendering/types'
import type { LegendFontPreset } from '../../../shared/legend-fonts/registry'
import type { PngImageExportResult } from './pngImageExport'
import { ImageExportFailure } from './svgImageExport'
import type { SvgImageExportResult } from './svgImageExport'

export type ImageProductFormat = 'svg' | 'png'
export interface ImageExportSnapshot { readonly layout: KeyboardLayout; readonly revision: number }
export interface ImageExportRequest {
  readonly format: ImageProductFormat
  readonly settings: ImageExportSettings
  readonly font: LegendFontRenderSpec
  readonly fontPreset: LegendFontPreset
  readonly dpi?: PngDpi
  /** In place of the resolution, for a PNG with a desk. */
  readonly pngWidth?: DeskPngWidth
}
export type GeneratedImageResult = SvgImageExportResult | PngImageExportResult
export interface ImageExportCandidate extends Omit<SvgImageExportResult, 'svgText'> {
  readonly svgText?: string
  readonly mimeType?: 'image/png'
  readonly generation: number
  readonly revision: number
  readonly format: ImageProductFormat
  readonly dpi?: PngDpi
  /** In place of the resolution, for a PNG with a desk. */
  readonly pngWidth?: DeskPngWidth
  readonly settingsIdentity: string
  readonly fontIdentity: string
  readonly fontResourceIdentity: string
  readonly renderMethodIdentity: string
}
export interface ImageExportState {
  readonly phase: 'idle' | 'generating' | 'result' | 'failure' | 'stale'
  readonly generation: number
  readonly candidate?: ImageExportCandidate
  readonly issues?: readonly ImageExportIssue[]
}

export function createImageExportSession(session: object, isCurrent: () => boolean,
  publish: (state: ImageExportState) => void,
  generateImage: (layout: KeyboardLayout, request: ImageExportRequest, signal: AbortSignal) => Promise<GeneratedImageResult>,
  release: (result: Pick<GeneratedImageResult, 'previewUrl'>) => void) {
  let live = true
  let generation = 0
  let activeAbort: AbortController | undefined
  let state: ImageExportState = { phase: 'idle', generation }
  const current = () => live && isCurrent()
  const update = (next: ImageExportState) => { state = next; publish(next) }
  const discard = () => {
    if (state.candidate) release(state.candidate)
  }
  const stopActive = () => { activeAbort?.abort(); activeAbort = undefined }
  const generate = (snapshot: ImageExportSnapshot, request: ImageExportRequest) => {
    if (!current()) return
    stopActive()
    const requestNumber = ++generation
    const usesFont = imageUsesLegendFont(snapshot.layout, request.settings)
    const requestFontIdentity = usesFont ? legendFontIdentity(request.font) : ''
    const requestFontResourceIdentity = usesFont && request.format === 'png' ? request.fontPreset.id : ''
    const requestRenderMethodIdentity = request.format === 'png'
      ? pngLegendRenderMethod(snapshot.layout, request.settings, request.fontPreset.id) : 'svg-text'
    const abort = new AbortController()
    activeAbort = abort
    discard()
    update({ phase: 'generating', generation: requestNumber })
    void generateImage(structuredClone(snapshot.layout), request, abort.signal).then(result => {
      if (!current() || requestNumber !== generation) { release(result); return }
      activeAbort = undefined
      update({ phase: 'result', generation: requestNumber, candidate: { ...result, generation: requestNumber,
        revision: snapshot.revision, format: request.format, dpi: request.dpi, pngWidth: request.pngWidth,
        settingsIdentity: imageSettingsIdentity(request.settings), fontIdentity: requestFontIdentity,
        fontResourceIdentity: requestFontResourceIdentity, renderMethodIdentity: requestRenderMethodIdentity } })
    }, error => {
      if (!current() || requestNumber !== generation || error instanceof DOMException && error.name === 'AbortError') return
      activeAbort = undefined
      const issues = error instanceof ImageExportFailure ? error.issues : [{ severity: 'error' as const,
        code: 'image.serialize_failed', path: 'image',
        message: `Image generation failed: ${error instanceof Error ? error.message : 'Unexpected failure.'}` }]
      update({ phase: 'failure', generation: requestNumber, issues })
    })
  }
  const invalidate = () => {
    if (!current()) return
    stopActive()
    generation++
    discard()
    update({ phase: 'stale', generation })
  }
  const output = (revision: number, request: ImageExportRequest, candidateGeneration?: number) => {
    const candidate = state.candidate
    const requestRenderMethodIdentity = request.format === 'png'
      ? (candidate?.renderMethodIdentity === 'none' ? 'none'
        : request.fontPreset.id === 'neo-retro' ? 'canvas-legend' : 'embedded-svg')
      : 'svg-text'
    if (!current() || state.phase !== 'result' || !candidate || candidate.generation !== generation
      || (candidateGeneration !== undefined && candidate.generation !== candidateGeneration)
      || candidate.revision !== revision || candidate.format !== request.format
      || candidate.dpi !== request.dpi || candidate.pngWidth !== request.pngWidth
      || candidate.settingsIdentity !== imageSettingsIdentity(request.settings)
      || (candidate.fontIdentity !== '' && candidate.fontIdentity !== legendFontIdentity(request.font))
      || (candidate.fontResourceIdentity !== '' && candidate.fontResourceIdentity !== request.fontPreset.id)
      || candidate.renderMethodIdentity !== requestRenderMethodIdentity) return
    return candidate
  }
  return { session, activate: () => { live = true }, getState: () => state, generate, invalidate, output, close: () => {
    if (!live) return
    live = false
    stopActive()
    generation++
    discard()
  } }
}
