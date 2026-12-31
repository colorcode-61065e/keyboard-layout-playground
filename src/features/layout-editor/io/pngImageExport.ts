import type { KeyboardLayout } from '../../../core/model/layout'
import { IMAGE_METADATA_SYSTEM_FONT, imageTextLines, pngDimensionsWithinProductLimit,
  pngLegendRenderMethod, PNG_MAX_LONG_EDGE, PNG_MAX_PIXELS, preliminaryPngBounds, prepareImageExport } from '../../../core/rendering/imageExport'
import type { ImageExportIssue, ImageExportParts, ImageExportSettings, PngDpi, PngSize } from '../../../core/rendering/imageExport'
import type { LayoutVisualModel } from '../../../core/rendering/types'
import { legendFontRenderSpec, resolveLegendFontPreset } from '../../../shared/legend-fonts/registry'
import type { LegendFontPreset } from '../../../shared/legend-fonts/registry'
import { codepointsOf, formatUnicodeRange, legendFontFaceCss, legendFontFilesFor, legendFontSliceSet } from '../../../shared/legend-fonts/slices'
import type { LegendFontSliceFile } from '../../../shared/legend-fonts/slices'
import { loadImageParts } from './imageExportParts'
import { generateSvgImage, ImageExportFailure } from './svgImageExport'
import type { SvgImageExportResult } from './svgImageExport'
import { generateCanvasLegendPng } from './canvasLegendPng'
import { canvasToPngBlob } from './pngCanvas'

export { canvasToPngBlob } from './pngCanvas'

export interface PngImageExportResult extends Omit<SvgImageExportResult, 'svgText'> {
  /** Not with a desk, whose PNG states no resolution. */
  readonly dpi?: PngDpi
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

async function fetchFont(url: string, timeoutMs: number, signal?: AbortSignal): Promise<ArrayBuffer> {
  const timeout = new AbortController()
  const relay = () => timeout.abort()
  signal?.addEventListener('abort', relay, { once: true })
  const timer = window.setTimeout(() => timeout.abort(), timeoutMs)
  try {
    const response = await fetch(url, { signal: timeout.signal })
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

/** The text drawn in the Legend Font: key legends and group names. */
export function legendFontText(visual: LayoutVisualModel): string {
  return [...visual.keys.flatMap(key => key.legends.flatMap(legend => legend.lines.map(line => line.text))),
    ...visual.groups.map(group => group.label?.text ?? '')].join('\n')
}

/**
 * The Legend Font files the PNG needs for `text`: of the chosen preset, the files drawing its characters; for the
 * characters it lacks or maps to an empty glyph, Neutral's files (the next font of the family list). The preset's
 * files come with the unicode-range they have on the page; Neutral's with just the characters of `text` they are
 * used for.
 * The preset's file holding the space always comes along, so that the preset is in the image even when Neutral draws
 * every character. The baseline does not depend on it: it is computed from the preset (textBaseline.ts), and every
 * file of a preset has the vertical metrics of the whole font.
 */
export async function pngLegendFontFiles(preset: LegendFontPreset, text: string): Promise<{
  readonly preset: LegendFontPreset; readonly files: readonly LegendFontSliceFile[] }[]> {
  const codepoints = codepointsOf(text)
  const own = await legendFontSliceSet(preset.id)
  if (!own) throw new ImageExportFailure([issue('image.font_fetch_failed',
    'The selected font is not configured for this deployment.', 'font')])
  const parts: { preset: LegendFontPreset; files: readonly LegendFontSliceFile[] }[] = []
  const ownPick = legendFontFilesFor(own, [...new Set([0x20, ...codepoints])])
  if (ownPick.files.length) parts.push({ preset, files: ownPick.files })
  const missing = codepoints.filter(codepoint => ownPick.missing.includes(codepoint) && codepoint !== 0x0a)
  if (preset.id !== 'neutral' && missing.length) {
    const neutral = resolveLegendFontPreset('neutral')
    const neutralPick = legendFontFilesFor((await legendFontSliceSet('neutral'))!, missing)
    // Only the characters the preset lacks: in the PNG, Neutral's files share the preset's family (embeddedFontCss),
    // where a later rule would win over the preset's own file for a character both hold.
    if (neutralPick.files.length) parts.push({ preset: neutral, files: neutralPick.files.map(file =>
      ({ url: file.url, unicodeRange: formatUnicodeRange(neutralPick.drawn.get(file)!) })) })
  }
  return parts
}

/**
 * The chosen files as @font-face rules with the font data inline, each with its unicode-range. Neutral's files
 * for the characters the preset lacks are written under the preset's own family and weight: a browser drawing
 * the SVG as an image does not wait for a font of a later family in the list, and drew those characters blank.
 * In one family they load with the preset's own files. On the page they are Neutral at 400 with no synthesized
 * bold (font-synthesis: none), and a face declared at the preset's weight is drawn as it is, so they look the same.
 */
export async function embeddedFontCss(preset: LegendFontPreset, text: string, timeoutMs: number, signal?: AbortSignal): Promise<string> {
  const parts = await pngLegendFontFiles(preset, text)
  const rules = await Promise.all(parts.flatMap(part => part.files.map(async file => {
    const data = `data:font/woff2;base64,${base64(await fetchFont(file.url, timeoutMs, signal))}`
    return legendFontFaceCss(preset, [{ url: data, unicodeRange: file.unicodeRange }], { fontDisplay: 'block' })
  })))
  return rules.join('\n')
}

export function preflightPngImage(layout: KeyboardLayout, settings: ImageExportSettings, preset: LegendFontPreset,
  size: PngSize, parts?: ImageExportParts) {
  const font = legendFontRenderSpec(preset)
  const prepared = prepareImageExport(structuredClone(layout), settings, font, parts)
  if (!('visual' in prepared)) throw new ImageExportFailure(prepared.issues)
  const preliminary = preliminaryPngBounds(prepared, size)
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
  const metadataLines = [prepared.titleText, prepared.authorText].flatMap(text => text === undefined ? [] : imageTextLines(text))
  return { font, usesLegendFont: renderMethod !== 'none', renderMethod,
    legendText: [legendFontText(prepared.visual), ...metadataLines].join('\n') }
}

export async function generatePngImage(layout: KeyboardLayout, settings: ImageExportSettings,
  preset: LegendFontPreset, size: PngSize,
  options: { readonly timeoutMs?: number; readonly signal?: AbortSignal;
    readonly generateSvg?: typeof generateSvgImage; readonly createImage?: () => HTMLImageElement;
    readonly createCanvas?: () => HTMLCanvasElement; readonly createObjectUrl?: (blob: Blob) => string;
    readonly revokeObjectUrl?: (url: string) => void;
    readonly generateCanvasLegend?: typeof generateCanvasLegendPng } = {}): Promise<PngImageExportResult> {
  checkAbort(options.signal)
  const timeoutMs = options.timeoutMs ?? 10000
  const dpi = typeof size === 'number' ? size : undefined
  const { font, usesLegendFont, renderMethod, legendText } = preflightPngImage(layout, settings, preset, size, await loadImageParts(settings))
  checkAbort(options.signal)
  if (renderMethod === 'canvas-legend') {
    return (options.generateCanvasLegend ?? generateCanvasLegendPng)(layout, settings, preset, size, {
      timeoutMs, signal: options.signal, generateSvg: options.generateSvg, createImage: options.createImage,
      createCanvas: options.createCanvas, createObjectUrl: options.createObjectUrl, revokeObjectUrl: options.revokeObjectUrl,
    })
  }
  let embeddedStyle: string | undefined
  if (usesLegendFont) embeddedStyle = await embeddedFontCss(preset, legendText, timeoutMs, options.signal)
  checkAbort(options.signal)
  const svg = await (options.generateSvg ?? generateSvgImage)(layout, settings, font, { embeddedStyle, fontTimeoutMs: timeoutMs,
    ...(typeof size === 'number' ? { pngDpi: size } : { pngWidth: size.width }), signal: options.signal, fontLoadFailureCode: 'image.font_decode_failed',
    ...(preset.canEmbedInSvg ? {} : { metadataFont: IMAGE_METADATA_SYSTEM_FONT }) })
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
    const blob = await canvasToPngBlob(canvas, dpi)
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
      dpi, mimeType: 'image/png' }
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
