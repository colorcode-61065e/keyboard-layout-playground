import type { Bounds } from '../../../core/geometry/rect'
import type { KeyboardLayout } from '../../../core/model/layout'
import { IMAGE_METADATA_SYSTEM_FONT, legendFontText, pngDimensionsWithinProductLimit, pngPixelsPerU, preliminaryPngBounds, prepareImageExport, unionBounds } from '../../../core/rendering/imageExport'
import type { ImageExportIssue, ImageExportSettings, PngDpi, PngSize } from '../../../core/rendering/imageExport'
import { hangingBaselineShift } from '../../../core/rendering/textBaseline'
import type { KeyVisualModel, LayoutVisualModel } from '../../../core/rendering/types'
import { legendFontRenderSpec } from '../../../shared/legend-fonts/registry'
import type { LegendFontPreset } from '../../../shared/legend-fonts/registry'
import { canvasToPngBlob } from './pngCanvas'
import { loadImageParts } from './imageExportParts'
import { generateSvgImage, ImageExportFailure } from './svgImageExport'
import type { SvgImageExportResult } from './svgImageExport'

export interface CanvasLegendPngResult extends Omit<SvgImageExportResult, 'svgText'> {
  readonly dpi?: PngDpi
  readonly mimeType: 'image/png'
  readonly loadedFace: string
}

export interface CanvasLegendPngOptions {
  readonly timeoutMs?: number
  readonly signal?: AbortSignal
  readonly generateSvg?: typeof generateSvgImage
  readonly createImage?: () => HTMLImageElement
  readonly createCanvas?: () => HTMLCanvasElement
  readonly createObjectUrl?: (blob: Blob) => string
  readonly revokeObjectUrl?: (url: string) => void
  readonly fontSet?: Pick<FontFaceSet, 'load'>
}

function failure(code: ImageExportIssue['code'], message: string, path = 'canvas-legend'): ImageExportFailure {
  return new ImageExportFailure([{ severity: 'error', code, message, path }])
}

function checkAbort(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException('Canvas Legend PNG generation was cancelled.', 'AbortError')
}

function waitWithTimeout<T>(promise: Promise<T>, timeoutMs: number, timeoutFailure: ImageExportFailure,
  signal?: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const finish = (callback: () => void) => { window.clearTimeout(timer); signal?.removeEventListener('abort', abort); callback() }
    const abort = () => finish(() => reject(new DOMException('Canvas Legend PNG generation was cancelled.', 'AbortError')))
    const timer = window.setTimeout(() => finish(() => reject(timeoutFailure)), timeoutMs)
    signal?.addEventListener('abort', abort, { once: true })
    promise.then(value => finish(() => resolve(value)), error => finish(() => reject(error)))
  })
}

function fontCss(fontSizePx: number, family: string, weight: number, style: string) {
  return `${style} ${weight} ${fontSizePx}px ${family}`
}

function canvasAlign(anchor: 'start' | 'middle' | 'end'): CanvasTextAlign {
  return anchor === 'middle' ? 'center' : anchor
}

function transformPoint(x: number, y: number, key: KeyVisualModel) {
  const radians = key.rotation * Math.PI / 180
  const cosine = Math.cos(radians), sine = Math.sin(radians)
  return { x: key.position.x + x * cosine - y * sine, y: key.position.y + x * sine + y * cosine }
}

/**
 * `text` in the parts a canvas has to draw one by one so that no ligature joins them (see LITERAL_TEXT): a canvas has
 * no setting for that. Cut where fonts join letters; the other pairs keep their kerning. A zero width non-joiner in
 * the text would do in Chromium and Firefox, but WebKit then draws the letter before it in another font.
 */
export function ligatureFreeRuns(text: string): string[] {
  return text.replace(/[ft](?=[a-z])|T(?=h)/g, '$&\n').split('\n')
}

/** The runs of a line and where they start, and the ink of the whole, all in pixels from the anchor. Sets textAlign. */
function layLine(context: CanvasRenderingContext2D, text: string, anchor: CanvasTextAlign) {
  const parts = ligatureFreeRuns(text), whole = parts.length === 1
  context.textAlign = whole ? anchor : 'left'
  const metrics = parts.map(part => context.measureText(part))
  const width = whole ? 0 : metrics.reduce((sum, item) => sum + item.width, 0)
  let x = anchor === 'center' ? -width / 2 : anchor === 'end' ? -width : 0
  const runs = parts.map((part, index) => {
    const run = { text: part, x }
    x += metrics[index].width
    return run
  })
  return { runs,
    left: Math.max(...metrics.map((item, index) => item.actualBoundingBoxLeft - runs[index].x)),
    right: Math.max(...metrics.map((item, index) => item.actualBoundingBoxRight + runs[index].x)),
    ascent: Math.max(...metrics.map(item => item.actualBoundingBoxAscent)),
    descent: Math.max(...metrics.map(item => item.actualBoundingBoxDescent)) }
}

function lineInkBounds(context: CanvasRenderingContext2D, text: string, x: number, centerY: number,
  anchor: CanvasTextAlign, pixelsPerU: number): Bounds | undefined {
  if (text === '') return undefined
  context.textBaseline = 'alphabetic'
  const ink = layLine(context, text, anchor)
  if (![ink.left, ink.right, ink.ascent, ink.descent].every(Number.isFinite)) throw failure('image.measurement_failed', 'Canvas text ink metrics are unavailable.')
  const ascent = ink.ascent / pixelsPerU
  const descent = ink.descent / pixelsPerU
  const baseline = centerY + (ascent - descent) / 2
  return { minX: x - ink.left / pixelsPerU, minY: baseline - ascent,
    maxX: x + ink.right / pixelsPerU, maxY: baseline + descent }
}

export function measureCanvasLegendBounds(visual: LayoutVisualModel, pixelsPerU: number,
  context: CanvasRenderingContext2D): Bounds | undefined {
  let result: Bounds | undefined
  for (const key of visual.keys) for (const legend of key.legends) {
    context.font = fontCss(legend.fontSize * pixelsPerU, legend.fontFamily, legend.fontWeight, legend.fontStyle)
    context.fontKerning = 'normal'
    context.direction = 'ltr'
    for (const line of legend.lines) {
      const local = lineInkBounds(context, line.text, legend.x, line.centerY, canvasAlign(legend.textAnchor), pixelsPerU)
      if (!local) continue
      const corners = [transformPoint(local.minX, local.minY, key), transformPoint(local.maxX, local.minY, key),
        transformPoint(local.maxX, local.maxY, key), transformPoint(local.minX, local.maxY, key)]
      const world = { minX: Math.min(...corners.map(point => point.x)), minY: Math.min(...corners.map(point => point.y)),
        maxX: Math.max(...corners.map(point => point.x)), maxY: Math.max(...corners.map(point => point.y)) }
      result = result ? unionBounds(result, world) : world
    }
  }
  return result
}

export function paintCanvasLegends(context: CanvasRenderingContext2D, visual: LayoutVisualModel,
  bounds: Bounds, pixelsPerU: number) {
  // The names of the groups are below the legends, as in the SVG.
  for (const { label } of visual.groups) {
    if (!label) continue
    context.save()
    context.fillStyle = label.color
    context.font = fontCss(label.fontSize * pixelsPerU, label.fontFamily, label.fontWeight, label.fontStyle)
    context.fontKerning = 'normal'
    context.direction = 'ltr'
    context.textBaseline = 'alphabetic'
    for (const run of layLine(context, label.text, canvasAlign(label.textAnchor)).runs) context.fillText(run.text,
      (label.x - bounds.minX) * pixelsPerU + run.x, (label.y - bounds.minY + hangingBaselineShift(label.fontMetrics, label.fontSize)) * pixelsPerU)
    context.restore()
  }
  for (const key of visual.keys) for (const legend of key.legends) {
    context.save()
    context.translate((key.position.x - bounds.minX) * pixelsPerU, (key.position.y - bounds.minY) * pixelsPerU)
    context.rotate(key.rotation * Math.PI / 180)
    context.fillStyle = legend.color.value
    context.font = fontCss(legend.fontSize * pixelsPerU, legend.fontFamily, legend.fontWeight, legend.fontStyle)
    context.fontKerning = 'normal'
    context.direction = 'ltr'
    context.textBaseline = 'alphabetic'
    for (const line of legend.lines) {
      if (line.text === '') continue
      const { runs, ascent, descent } = layLine(context, line.text, canvasAlign(legend.textAnchor))
      if (![ascent, descent].every(Number.isFinite)) {
        context.restore()
        throw failure('image.measurement_failed', 'Canvas text baseline metrics are unavailable.')
      }
      const baseline = line.centerY * pixelsPerU + (ascent - descent) / 2
      for (const run of runs) context.fillText(run.text, legend.x * pixelsPerU + run.x, baseline)
    }
    context.restore()
  }
}

async function loadCanvasFace(preset: LegendFontPreset, visual: LayoutVisualModel, timeoutMs: number,
  fontSet: Pick<FontFaceSet, 'load'> | undefined, signal?: AbortSignal): Promise<string> {
  checkAbort(signal)
  if (!fontSet || typeof fontSet.load !== 'function') {
    throw failure('image.font_load_failed', 'CSS Font Loading API is unavailable.', 'font')
  }
  const text = legendFontText(visual)
  // Load only the CSS-connected target face. The Canvas font retains its fallback stack below.
  const descriptor = fontCss(32, `"${preset.cssFamily}"`, preset.fontWeight, preset.fontStyle)
  let faces: FontFace[]
  try {
    faces = await waitWithTimeout(fontSet.load(descriptor, text), timeoutMs,
      failure('image.font_load_timeout', 'Legend Font loading timed out before PNG generation.', 'font'), signal)
  } catch (error) {
    if (error instanceof ImageExportFailure || (error instanceof DOMException && error.name === 'AbortError')) throw error
    throw failure('image.font_load_failed',
      `The Legend Font needed for PNG generation could not be loaded: ${error instanceof Error ? error.message : String(error)}`, 'font')
  }
  checkAbort(signal)
  // A successful non-empty load of the primary-only descriptor proves that a matching
  // CSS face exists and is ready; family/weight CSSOM serialization varies by engine.
  if (faces.length === 0 || faces.some(face => face.status !== 'loaded')) {
    throw failure('image.font_load_failed', `The requested ${preset.label} face was not confirmed as loaded.`, 'font')
  }
  return `${preset.cssFamily} ${preset.fontWeight} ${preset.fontStyle}`
}

async function decode(url: string, timeoutMs: number, createImage: () => HTMLImageElement, signal?: AbortSignal) {
  const image = createImage()
  image.src = url
  try {
    await waitWithTimeout(image.decode(), timeoutMs,
      failure('image.decode_failed', 'Canvas Legend image decode timed out.', 'image'), signal)
  } catch (error) {
    if (error instanceof ImageExportFailure || error instanceof DOMException) throw error
    throw failure('image.decode_failed',
      `Canvas Legend image decode failed: ${error instanceof Error ? error.message : String(error)}`, 'image')
  }
  checkAbort(signal)
  return image
}

export async function generateCanvasLegendPng(layout: KeyboardLayout, settings: ImageExportSettings,
  preset: LegendFontPreset, size: PngSize, options: CanvasLegendPngOptions = {}): Promise<CanvasLegendPngResult> {
  const timeoutMs = options.timeoutMs ?? 10000
  const dpi = typeof size === 'number' ? size : undefined
  const font = legendFontRenderSpec(preset)
  const prepared = prepareImageExport(structuredClone(layout), settings, font, await loadImageParts(settings))
  checkAbort(options.signal)
  if (!('visual' in prepared)) throw new ImageExportFailure(prepared.issues)
  const preliminary = preliminaryPngBounds(prepared, size)
  if (!preliminary) throw failure('image.invalid_resolution', 'PNG resolution or preliminary dimensions are invalid.', 'resolution')
  const pixelsPerU = dpi === undefined ? preliminary.width / (preliminary.viewBox.maxX - preliminary.viewBox.minX) : pngPixelsPerU(dpi)
  if (!prepared.hasLegendText && !prepared.hasGroupText) throw failure('image.serialize_failed', 'Canvas Legend PNG requires visible key legends or group names.')
  const loadedFace = await loadCanvasFace(preset, prepared.visual, timeoutMs,
    options.fontSet ?? document.fonts, options.signal)
  const createCanvas = options.createCanvas ?? (() => document.createElement('canvas'))
  const metricsCanvas = createCanvas()
  metricsCanvas.width = 1
  metricsCanvas.height = 1
  const metrics = metricsCanvas.getContext('2d')
  if (!metrics) throw failure('image.canvas_unavailable', 'Canvas text measurement context is unavailable.')
  const legendBounds = measureCanvasLegendBounds(prepared.visual, pixelsPerU, metrics)
  checkAbort(options.signal)
  const base = await (options.generateSvg ?? generateSvgImage)(layout, settings, font, { ...(typeof size === 'number' ? { pngDpi: size } : { pngWidth: size.width }),
    signal: options.signal, omitLegendsInFinal: true, additionalArtworkBounds: legendBounds,
    metadataFont: IMAGE_METADATA_SYSTEM_FONT })
  const createImage = options.createImage ?? (() => new Image())
  const createObjectUrl = options.createObjectUrl ?? URL.createObjectURL
  const revokeObjectUrl = options.revokeObjectUrl ?? URL.revokeObjectURL
  let previewUrl: string | undefined
  try {
    if (!pngDimensionsWithinProductLimit(base.bounds.width, base.bounds.height)) {
      throw failure('image.png_size_limit', 'Canvas Legend PNG exceeds the product size limit.', 'dimensions')
    }
    const image = await decode(base.previewUrl, timeoutMs, createImage, options.signal)
    const canvas = createCanvas()
    canvas.width = base.bounds.width
    canvas.height = base.bounds.height
    const context = canvas.getContext('2d')
    if (!context) throw failure('image.canvas_unavailable', 'Canvas Legend rendering context is unavailable.')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    paintCanvasLegends(context, prepared.visual, base.bounds.viewBox, pixelsPerU)
    const blob = await canvasToPngBlob(canvas, dpi)
    checkAbort(options.signal)
    previewUrl = createObjectUrl(blob)
    const decoded = await decode(previewUrl, timeoutMs, createImage, options.signal)
    if (decoded.naturalWidth !== canvas.width || decoded.naturalHeight !== canvas.height) {
      throw failure('image.png_dimension_mismatch', 'Canvas Legend PNG dimensions do not match its measured bounds.', 'png')
    }
    return { blob, previewUrl, bounds: base.bounds, hasText: base.hasText, issues: base.issues,
      dpi, mimeType: 'image/png', loadedFace }
  } catch (error) {
    if (previewUrl) revokeObjectUrl(previewUrl)
    throw error
  } finally {
    revokeObjectUrl(base.previewUrl)
  }
}
