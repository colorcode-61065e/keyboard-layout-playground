import type { KeyboardLayout } from '../../../core/model/layout'
import { computePngRasterBounds, pngDimensionsWithinProductLimit,
  pngLegendRenderMethod, PNG_MAX_LONG_EDGE, PNG_MAX_PIXELS, prepareImageExport } from '../../../core/rendering/imageExport'
import type { ImageExportIssue, ImageExportSettings, PngResolution } from '../../../core/rendering/imageExport'
import { legendFontRenderSpec, resolveLegendFontPreset } from '../../../shared/legend-fonts/registry'
import type { LegendFontPreset } from '../../../shared/legend-fonts/registry'
import { generateSvgImage, ImageExportFailure } from './svgImageExport'
import type { SvgImageExportResult } from './svgImageExport'
import { generateCanvasLegendPng } from './canvasLegendPng'
import { canvasToPngBlob } from './pngCanvas'

export { canvasToPngBlob } from './pngCanvas'

export interface PngImageExportResult extends Omit<SvgImageExportResult, 'svgText'> {
  readonly resolution: PngResolution
  readonly mimeType: 'image/png'
}

function issue(code: ImageExportIssue['code'], message: string, path = 'image',
  values?: Readonly<Record<string, string | number>>): ImageExportIssue {
  return { severity: 'error', code, message, path, ...(values ? { values } : {}) }
}

function waitWithTimeout<T>(promise: Promise<T>, timeoutMs: number, failure: ImageExportIssue,
  signal?: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const finish = (callback: () => void) => { window.clearTimeout(timer); signal?.removeEventListener('abort', abort); callback() }
    const abort = () => finish(() => reject(new DOMException('PNG generation was cancelled.', 'AbortError')))
    const timer = window.setTimeout(() => finish(() => reject(new ImageExportFailure([failure]))), timeoutMs)
    signal?.addEventListener('abort', abort, { once: true })
    promise.then(value => finish(() => resolve(value)), error => finish(() => reject(new ImageExportFailure([{
      ...failure, details: `${failure.message} ${error instanceof Error ? error.message : 'Unexpected decode failure.'}`,
    }]))))
  })
}

function checkAbort(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException('PNG generation was cancelled.', 'AbortError')
}

async function fetchFont(font: LegendFontPreset, timeoutMs: number, signal?: AbortSignal): Promise<ArrayBuffer> {
  if (!font.assetUrl) throw new ImageExportFailure([issue('image.font_fetch_failed',
    'The selected font is not configured for this deployment.', 'font')])
  const timeout = new AbortController()
  const relay = () => timeout.abort()
  signal?.addEventListener('abort', relay, { once: true })
  const timer = window.setTimeout(() => timeout.abort(), timeoutMs)
  try {
    const response = await fetch(font.assetUrl, { signal: timeout.signal })
    if (!response.ok) throw new ImageExportFailure([issue('image.font_fetch_failed',
      `Font retrieval failed with HTTP ${response.status}.`, 'font')])
    const buffer = await response.arrayBuffer()
    const signature = String.fromCharCode(...new Uint8Array(buffer.slice(0, 4)))
    if (signature !== 'wOF2') throw new ImageExportFailure([issue('image.font_response_invalid',
      'The retrieved font resource is not a valid WOFF2 file.', 'font')])
    return buffer
  } catch (error) {
    if (error instanceof ImageExportFailure) throw error
    if (signal?.aborted) throw new DOMException('PNG generation was cancelled.', 'AbortError')
    if (timeout.signal.aborted) throw new ImageExportFailure([
      issue('image.font_fetch_timeout', 'Font retrieval timed out before PNG generation.', 'font')])
    throw new ImageExportFailure([issue('image.font_fetch_failed',
      `Font retrieval failed: ${error instanceof Error ? error.message : 'Unexpected failure.'}`, 'font')])
  } finally {
    window.clearTimeout(timer)
    signal?.removeEventListener('abort', relay)
  }
}

function base64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let value = ''
  const chunk = 0x8000
  for (let start = 0; start < bytes.length; start += chunk) {
    value += String.fromCharCode(...bytes.subarray(start, Math.min(start + chunk, bytes.length)))
  }
  return btoa(value)
}

async function fontFaceCss(font: LegendFontPreset, timeoutMs: number, signal?: AbortSignal): Promise<string> {
  const encoded = base64(await fetchFont(font, timeoutMs, signal))
  return `@font-face{font-family:"${font.cssFamily}";src:url("data:font/woff2;base64,${encoded}") format("woff2");font-weight:${font.fontWeight};font-style:normal;font-display:block;}`
}

export function preflightPngImage(layout: KeyboardLayout, settings: ImageExportSettings, preset: LegendFontPreset,
  resolution: PngResolution) {
  const font = legendFontRenderSpec(preset)
  const prepared = prepareImageExport(structuredClone(layout), settings, font)
  if (!('visual' in prepared)) throw new ImageExportFailure(prepared.issues)
  const preliminary = computePngRasterBounds(prepared.formalBounds, settings.padding, resolution)
  if (!preliminary) throw new ImageExportFailure([issue('image.invalid_resolution',
    'PNG resolution or preliminary dimensions are invalid.', 'resolution')])
  if (!pngDimensionsWithinProductLimit(preliminary.width, preliminary.height)) throw new ImageExportFailure([
    issue('image.png_size_limit', `PNG dimensions ${preliminary.width} × ${preliminary.height}px exceed the product limit.`,
      'dimensions', { width: preliminary.width, height: preliminary.height,
        maxLongEdge: PNG_MAX_LONG_EDGE, maxPixels: PNG_MAX_PIXELS })])
  const renderMethod = pngLegendRenderMethod(layout, settings, preset.id)
  if (prepared.hasLegendText && renderMethod !== 'canvas-legend' && (!preset.canBundle || !preset.canEmbedInSvg)) throw new ImageExportFailure([
    issue('image.font_unsupported_png',
      'The selected Legend Font is not supported by the current PNG generation method. Choose another font or hide legends.', 'font')])
  return { font, usesLegendFont: prepared.hasLegendText, renderMethod }
}

export async function generatePngImage(layout: KeyboardLayout, settings: ImageExportSettings,
  preset: LegendFontPreset, resolution: PngResolution,
  options: { readonly timeoutMs?: number; readonly signal?: AbortSignal;
    readonly generateSvg?: typeof generateSvgImage; readonly createImage?: () => HTMLImageElement;
    readonly createCanvas?: () => HTMLCanvasElement; readonly createObjectUrl?: (blob: Blob) => string;
    readonly revokeObjectUrl?: (url: string) => void;
    readonly generateCanvasLegend?: typeof generateCanvasLegendPng } = {}): Promise<PngImageExportResult> {
  checkAbort(options.signal)
  const timeoutMs = options.timeoutMs ?? 10000
  const { font, usesLegendFont, renderMethod } = preflightPngImage(layout, settings, preset, resolution)
  if (renderMethod === 'canvas-legend') {
    return (options.generateCanvasLegend ?? generateCanvasLegendPng)(layout, settings, preset, resolution, {
      timeoutMs, signal: options.signal, generateSvg: options.generateSvg, createImage: options.createImage,
      createCanvas: options.createCanvas, createObjectUrl: options.createObjectUrl, revokeObjectUrl: options.revokeObjectUrl,
    })
  }
  let embeddedStyle: string | undefined
  if (usesLegendFont) {
    const neutral = resolveLegendFontPreset('neutral')
    const faces = [preset, ...(preset.id === neutral.id ? [] : [neutral])]
    embeddedStyle = (await Promise.all(faces.map(face => fontFaceCss(face, timeoutMs, options.signal)))).join('\n')
  }
  checkAbort(options.signal)
  const svg = await (options.generateSvg ?? generateSvgImage)(layout, settings, font, { embeddedStyle, fontTimeoutMs: timeoutMs,
    rasterResolution: resolution, signal: options.signal, fontLoadFailureCode: 'image.font_decode_failed' })
  let pngUrl: string | undefined
  try {
    checkAbort(options.signal)
    const image = options.createImage?.() ?? new Image()
    image.src = svg.previewUrl
    await waitWithTimeout(image.decode(), timeoutMs,
      issue('image.decode_failed', 'The PNG resource SVG could not be decoded.', 'image'), options.signal)
    checkAbort(options.signal)
    const canvas = options.createCanvas?.() ?? document.createElement('canvas')
    canvas.width = svg.bounds.width
    canvas.height = svg.bounds.height
    const context = canvas.getContext('2d')
    if (!context) throw new ImageExportFailure([issue('image.canvas_unavailable', 'A 2D canvas context is unavailable.', 'canvas')])
    context.drawImage(image, 0, 0, svg.bounds.width, svg.bounds.height)
    const blob = await canvasToPngBlob(canvas)
    checkAbort(options.signal)
    pngUrl = (options.createObjectUrl ?? URL.createObjectURL)(blob)
    const decoded = options.createImage?.() ?? new Image()
    decoded.src = pngUrl
    await waitWithTimeout(decoded.decode(), timeoutMs,
      issue('image.png_decode_failed', 'The generated PNG Blob could not be decoded.', 'png'), options.signal)
    if (decoded.naturalWidth !== svg.bounds.width || decoded.naturalHeight !== svg.bounds.height) {
      throw new ImageExportFailure([issue('image.png_dimension_mismatch',
        `Decoded PNG dimensions ${decoded.naturalWidth} × ${decoded.naturalHeight}px do not match ${svg.bounds.width} × ${svg.bounds.height}px.`,
        'png', { width: svg.bounds.width, height: svg.bounds.height })])
    }
    return { blob, previewUrl: pngUrl, bounds: svg.bounds, hasText: svg.hasText, issues: svg.issues,
      resolution, mimeType: 'image/png' }
  } catch (error) {
    if (pngUrl) (options.revokeObjectUrl ?? URL.revokeObjectURL)(pngUrl)
    if (error instanceof ImageExportFailure || error instanceof DOMException) throw error
    throw new ImageExportFailure([issue('image.decode_failed',
      `The temporary SVG could not be rasterized: ${error instanceof Error ? error.message : 'Unexpected failure.'}`)])
  } finally {
    (options.revokeObjectUrl ?? URL.revokeObjectURL)(svg.previewUrl)
  }
}

export function releasePngImage(result: Pick<PngImageExportResult, 'previewUrl'>) {
  URL.revokeObjectURL(result.previewUrl)
}
