/* eslint-disable react-refresh/only-export-components -- browser export boundary intentionally owns private serialization components and exported I/O helpers. */
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import type { Bounds } from '../../../core/geometry/rect'
import { computePngRasterBounds, contentBoundsForCorners, finalizeImageBounds, pngDimensionsWithinProductLimit,
  IMAGE_METADATA_TOKENS, imageTextLines, imageViewBoxAttribute, measurementImageBounds, PNG_MAX_LONG_EDGE,
  PNG_MAX_PIXELS, prepareImageExport, unionBounds } from '../../../core/rendering/imageExport'
import type { ImageExportIssue, ImageExportSettings, PngDpi } from '../../../core/rendering/imageExport'
import type { LegendFontRenderSpec } from '../../../core/rendering/types'
import type { LayoutVisualModel } from '../../../core/rendering/types'
import type { KeyboardLayout } from '../../../core/model/layout'
import { LayoutArtwork } from '../rendering/LayoutArtwork'

export interface SvgImageExportResult {
  readonly blob: Blob
  readonly svgText: string
  readonly previewUrl: string
  readonly bounds: NonNullable<ReturnType<typeof finalizeImageBounds>>
  /** Each painted element of the keys and groups, strokes included, in u. The background is not one of them. */
  readonly drawnBounds?: readonly Bounds[]
  readonly hasText: boolean
  readonly issues: readonly ImageExportIssue[]
}

export class ImageExportFailure extends Error {
  readonly issues: readonly ImageExportIssue[]
  constructor(issues: readonly ImageExportIssue[]) {
    super(issues[0]?.message ?? 'Image export failed.')
    this.name = 'ImageExportFailure'
    this.issues = issues
  }
}

let measurementGeneration = 0

export interface ExportMetadataBlock {
  readonly text: string
  readonly lines: readonly string[]
  readonly x: number
  readonly y: number
  readonly fontSize: number
  readonly textAnchor: 'start' | 'end'
  readonly localBounds: Bounds
  readonly bounds: Bounds
}

export interface ExportMetadataBlocks {
  readonly title?: ExportMetadataBlock
  readonly author?: ExportMetadataBlock
}

export interface ExportMetadataLayout {
  /** What the image has to hold, without the padding. */
  readonly bounds: Bounds
  /** The texts in their places, once the edges of the image are known. */
  readonly blocks: (image: Bounds) => ExportMetadataBlocks
}

function rootStyle(width: number, height: number): React.CSSProperties {
  return { position: 'fixed', left: '-100000px', top: '-100000px', width: `${width}px`, height: `${height}px`,
    overflow: 'visible', opacity: 0, pointerEvents: 'none' }
}

function MetadataText({ role, text, font, color, fontSize, textAnchor, x = 0, y = 0 }: {
  role: 'title' | 'author'; text: string; font: LegendFontRenderSpec; color: string; fontSize: number; textAnchor: 'start' | 'end'; x?: number; y?: number
}) {
  // On the alphabetic baseline: where "central" is depends on the font, and on how the browser reads it.
  const { ascent, lineHeight } = IMAGE_METADATA_TOKENS
  return <text data-export-metadata={role} x={x} textAnchor={textAnchor} fill={color}
    fontSize={fontSize} fontFamily={font.fontFamily} fontWeight={font.fontWeight}
    fontStyle={font.fontStyle} xmlSpace="preserve"
    style={{ whiteSpace: 'pre', fontSynthesis: 'none' }}>
    {imageTextLines(text).map((line, index) => <tspan key={index} x={x} y={y + (ascent + index * lineHeight) * fontSize}>{line}</tspan>)}
  </text>
}

function ExportSvg({ prepared, metadataFont: font, resourceNamespace, bounds, embeddedStyle, metadataLayout, finalVisual }: {
  prepared: Extract<ReturnType<typeof prepareImageExport>, { visual: unknown }>
  metadataFont: LegendFontRenderSpec
  resourceNamespace: string
  bounds?: NonNullable<ReturnType<typeof finalizeImageBounds>>
  embeddedStyle?: string
  metadataLayout?: ExportMetadataBlocks
  finalVisual?: LayoutVisualModel
}) {
  const box = bounds?.viewBox
  const color = prepared.metadataColor
  // Without final bounds this is the measurement SVG: the same px/u as the export, so text
  // is laid out at the size it is drawn (see measurementImageBounds).
  const measurement = bounds ? undefined : measurementImageBounds(prepared.formalBounds)
  return <svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"
    {...(bounds ? { width: bounds.width, height: bounds.height, viewBox: imageViewBoxAttribute(box!) }
      : { width: measurement!.width, height: measurement!.height, viewBox: measurement!.viewBox })}
    style={measurement ? rootStyle(measurement.width, measurement.height) : undefined}>
    {embeddedStyle && <style>{embeddedStyle}</style>}
    {bounds && prepared.settings.background === 'document' && <rect data-export-background=""
      x={box!.minX} y={box!.minY} width={box!.maxX - box!.minX} height={box!.maxY - box!.minY}
      fill={prepared.visual.background.value} />}
    <g data-export-artwork=""><LayoutArtwork visual={finalVisual ?? prepared.visual} resourceNamespace={resourceNamespace} /></g>
    {prepared.titleText && (metadataLayout?.title
      ? <g transform={`translate(${metadataLayout.title.x} ${metadataLayout.title.y})`}><MetadataText role="title"
        text={prepared.titleText} font={font} color={color} fontSize={IMAGE_METADATA_TOKENS.titleFontSize} textAnchor="start" /></g>
      : <MetadataText role="title" text={prepared.titleText} font={font} color={color} fontSize={IMAGE_METADATA_TOKENS.titleFontSize} textAnchor="start" />)}
    {prepared.authorText && (metadataLayout?.author
      ? <g transform={`translate(${metadataLayout.author.x} ${metadataLayout.author.y})`}><MetadataText role="author"
        text={prepared.authorText} font={font} color={color} fontSize={IMAGE_METADATA_TOKENS.authorFontSize} textAnchor="end" /></g>
      : <MetadataText role="author" text={prepared.authorText} font={font} color={color} fontSize={IMAGE_METADATA_TOKENS.authorFontSize} textAnchor="end" />)}
  </svg>
}

function issue(code: ImageExportIssue['code'], message: string, path = 'image',
  values?: Readonly<Record<string, string | number>>): ImageExportIssue {
  return { severity: 'error', code, message, path, ...(values ? { values } : {}) }
}

function aborted(): never {
  throw new DOMException('Image export was cancelled.', 'AbortError')
}

function checkAbort(signal?: AbortSignal) {
  if (signal?.aborted) aborted()
}

function finiteBounds(bounds: Bounds): boolean {
  return [bounds.minX, bounds.minY, bounds.maxX, bounds.maxY].every(Number.isFinite)
    && bounds.maxX > bounds.minX && bounds.maxY > bounds.minY
}

function transformedElementBounds(element: SVGGraphicsElement, root: SVGGraphicsElement): Bounds | null | undefined {
  const box = element.getBBox()
  if (![box.x, box.y, box.width, box.height].every(Number.isFinite) || box.width < 0 || box.height < 0) return undefined
  const stroke = element.getAttribute('stroke')
  const strokeOpacity = Number(element.getAttribute('stroke-opacity') ?? 1)
  const strokeWidth = stroke && stroke !== 'none' && strokeOpacity !== 0 ? Number(element.getAttribute('stroke-width') ?? 1) : 0
  if (!Number.isFinite(strokeWidth) || strokeWidth < 0) return undefined
  const half = strokeWidth / 2
  // A box with no counted stroke and a zero width or height paints nothing.
  // Empty tspans (an explicit blank legend line) have a zero-area bbox, and
  // Chromium measures text without ink (only spaces, or glyphs drawn empty by
  // the font) at the measurement scale as a zero-height box with a positive
  // width. None of these contribute painted extent, so they must not turn an
  // otherwise measurable image into a failure. A stroked element keeps its
  // stroke extent even when its box is a line.
  if ((box.width === 0 || box.height === 0) && half === 0) return null
  const matrix = element.getCTM()
  const rootMatrix = root.getCTM()
  if (!matrix || !rootMatrix) return undefined
  const relative = rootMatrix.inverse().multiply(matrix)
  const corners = [
    new DOMPoint(box.x - half, box.y - half),
    new DOMPoint(box.x + box.width + half, box.y - half),
    new DOMPoint(box.x + box.width + half, box.y + box.height + half),
    new DOMPoint(box.x - half, box.y + box.height + half),
  ].map(point => point.matrixTransform(relative))
  const result = { minX: Math.min(...corners.map(point => point.x)), minY: Math.min(...corners.map(point => point.y)),
    maxX: Math.max(...corners.map(point => point.x)), maxY: Math.max(...corners.map(point => point.y)) }
  return finiteBounds(result) ? result : undefined
}

/** `knownBounds` holds the keys and the cases; the cases are not measured: their shape says where they end, exactly and in every browser. */
function measureArtwork(svg: SVGSVGElement, knownBounds: Bounds): { readonly bounds: Bounds; readonly drawn: readonly Bounds[] } {
  let result = knownBounds
  const drawn: Bounds[] = []
  const artwork = svg.querySelector<SVGGElement>('[data-export-artwork]')
  if (!artwork) throw new ImageExportFailure([issue('image.measurement_failed', 'The export artwork could not be measured.')])
  const elements = Array.from(artwork.querySelectorAll<SVGGraphicsElement>('path, rect, circle, ellipse, text, tspan'))
    .filter(element => !element.closest('[data-layer="cases"]'))
  if (elements.length === 0) throw new ImageExportFailure([issue('image.measurement_failed', 'The export artwork contains no measurable graphics.')])
  for (const element of elements) {
    let measured: Bounds | null | undefined
    // Relative to the untransformed artwork group, whose user space is the viewBox space in u.
    // The outermost svg's own getCTM() is not used: browsers differ on whether it holds the viewBox scale.
    try { measured = transformedElementBounds(element, artwork) } catch { measured = undefined }
    if (measured === undefined) throw new ImageExportFailure([issue('image.measurement_failed', 'An artwork element could not be measured safely.')])
    if (measured === null) continue
    drawn.push(measured)
    result = unionBounds(result, measured)
  }
  return { bounds: result, drawn }
}

function shiftedBounds(bounds: Bounds, x: number, y: number): Bounds {
  return { minX: bounds.minX + x, minY: bounds.minY + y, maxX: bounds.maxX + x, maxY: bounds.maxY + y }
}

function sizeOf(bounds: Bounds) {
  return { width: bounds.maxX - bounds.minX, height: bounds.maxY - bounds.minY }
}

function measureMetadataProbe(svg: SVGSVGElement, role: 'title' | 'author', fontSize: number): Bounds | undefined {
  const element = svg.querySelector<SVGTextElement>(`[data-export-metadata="${role}"]`)
  if (!element) return undefined
  const box = element.getBBox()
  const tspans = Array.from(element.querySelectorAll<SVGTSpanElement>('tspan'))
  const advances = tspans.map(line => line.getComputedTextLength())
  if (![box.x, box.y, box.width, box.height, ...advances].every(Number.isFinite)) return undefined
  const maxAdvance = Math.max(0, ...advances)
  const { ascent, descent, lineHeight } = IMAGE_METADATA_TOKENS
  const height = (ascent + (tspans.length - 1) * lineHeight + descent) * fontSize
  const startX = role === 'title' ? 0 : -maxAdvance
  const endX = role === 'title' ? maxAdvance : 0
  // The height is that of the lines alone. The box of the text is as high as its font says, which browsers read
  // differently (Firefox from Chromium), and would give each its own image size.
  const bounds = { minX: Math.min(box.x, startX), minY: 0, maxX: Math.max(box.x + box.width, endX), maxY: height }
  return finiteBounds(bounds) ? bounds : undefined
}

function computeMetadataLayout(svg: SVGSVGElement, artwork: Bounds,
  prepared: Extract<ReturnType<typeof prepareImageExport>, { visual: unknown }>): ExportMetadataLayout {
  const titleLocal = prepared.titleText ? measureMetadataProbe(svg, 'title', IMAGE_METADATA_TOKENS.titleFontSize) : undefined
  const authorLocal = prepared.authorText ? measureMetadataProbe(svg, 'author', IMAGE_METADATA_TOKENS.authorFontSize) : undefined
  if (prepared.titleText && !titleLocal || prepared.authorText && !authorLocal) {
    throw new ImageExportFailure([issue('image.measurement_failed', 'Image metadata text could not be measured safely.', 'metadata')])
  }
  const place = (text: string, local: Bounds, x: number, y: number, fontSize: number, textAnchor: 'start' | 'end'): ExportMetadataBlock =>
    ({ text, lines: imageTextLines(text), x, y, fontSize, textAnchor, localBounds: local, bounds: shiftedBounds(local, x, y) })
  const titleBlock = (left: number, top: number) => titleLocal && prepared.titleText
    ? place(prepared.titleText, titleLocal, left - titleLocal.minX, top - titleLocal.minY, IMAGE_METADATA_TOKENS.titleFontSize, 'start') : undefined
  const authorBlock = (right: number, bottom: number) => authorLocal && prepared.authorText
    ? place(prepared.authorText, authorLocal, right - authorLocal.maxX, bottom - authorLocal.maxY, IMAGE_METADATA_TOKENS.authorFontSize, 'end') : undefined
  const { aspectRatio = 'auto', padding } = prepared.settings
  if (aspectRatio !== 'auto') {
    return { bounds: contentBoundsForCorners(artwork, padding, aspectRatio, titleLocal && sizeOf(titleLocal), authorLocal && sizeOf(authorLocal)),
      blocks: image => ({ title: titleBlock(image.minX + padding, image.minY + padding), author: authorBlock(image.maxX - padding, image.maxY - padding) }) }
  }
  const gap = IMAGE_METADATA_TOKENS.artworkGap
  // The left and right ends are those of the artwork; a text wider than it goes on to the right.
  const title = titleLocal && titleBlock(artwork.minX, artwork.minY - gap - sizeOf(titleLocal).height)
  const author = authorLocal && authorBlock(Math.max(artwork.maxX, artwork.minX + sizeOf(authorLocal).width), artwork.maxY + gap + sizeOf(authorLocal).height)
  let bounds = artwork
  for (const block of [title, author]) if (block) bounds = unionBounds(bounds, block.bounds)
  return { bounds, blocks: () => ({ title, author }) }
}

function waitWithTimeout<T>(promise: Promise<T>, timeoutMs: number, timeoutIssue: ImageExportIssue,
  signal?: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const finish = (callback: () => void) => { window.clearTimeout(timer); signal?.removeEventListener('abort', onAbort); callback() }
    const onAbort = () => finish(() => reject(new DOMException('Image export was cancelled.', 'AbortError')))
    const timer = window.setTimeout(() => finish(() => reject(new ImageExportFailure([timeoutIssue]))), timeoutMs)
    signal?.addEventListener('abort', onAbort, { once: true })
    promise.then(value => finish(() => resolve(value)), error => finish(() => reject(error)))
  })
}

async function waitForFonts(prepared: Extract<ReturnType<typeof prepareImageExport>, { visual: unknown }>,
  metadataFont: LegendFontRenderSpec, timeoutMs: number,
  signal?: AbortSignal, failureCode: ImageExportIssue['code'] = 'image.font_load_failed') {
  if (!prepared.hasText || typeof document.fonts?.load !== 'function') return
  const requests: Promise<FontFace[]>[] = []
  if (prepared.hasLegendText) {
    const text = prepared.visual.keys.flatMap(key => key.legends.flatMap(legend => legend.lines.map(line => line.text))).join('')
    requests.push(document.fonts.load(`${prepared.legendFont.fontStyle} ${prepared.legendFont.fontWeight} 16px ${prepared.legendFont.fontFamily}`, text))
  }
  if (prepared.hasGroupText) {
    const text = prepared.visual.groups.map(group => group.label?.text ?? '').join('')
    requests.push(document.fonts.load('normal 400 16px Helvetica, Arial, sans-serif', text))
  }
  if (prepared.hasMetadataText) {
    const text = [prepared.titleText, prepared.authorText].filter((value): value is string => value !== undefined).join('')
    requests.push(document.fonts.load(`${metadataFont.fontStyle} ${metadataFont.fontWeight} 16px ${metadataFont.fontFamily}`, text))
  }
  try {
    await waitWithTimeout(Promise.all(requests), timeoutMs,
      issue('image.font_load_timeout', 'Font loading timed out before image measurement.', 'font'), signal)
  } catch (error) {
    if (error instanceof ImageExportFailure) throw error
    throw new ImageExportFailure([issue(failureCode,
      `Font loading failed: ${error instanceof Error ? error.message : 'Unexpected failure.'}`, 'font')])
  }
}

function serialize(svg: SVGSVGElement): string {
  try {
    const text = new XMLSerializer().serializeToString(svg)
    if (!text.startsWith('<svg') || text.includes('<script') || text.includes('<foreignObject')) throw new Error('Unsafe or incomplete SVG output.')
    return text
  } catch (error) {
    throw new ImageExportFailure([issue('image.serialize_failed',
      `SVG serialization failed: ${error instanceof Error ? error.message : 'Unexpected failure.'}`)])
  }
}

async function decodePreview(blob: Blob, signal?: AbortSignal): Promise<string> {
  const url = URL.createObjectURL(blob)
  try {
    const image = new Image()
    image.src = url
    await waitWithTimeout(image.decode(), 10000,
      issue('image.decode_failed', 'The generated SVG image decode timed out.'), signal)
    checkAbort(signal)
    return url
  } catch (error) {
    URL.revokeObjectURL(url)
    throw new ImageExportFailure([issue('image.decode_failed',
      `The generated SVG could not be decoded as an independent image: ${error instanceof Error ? error.message : 'Unexpected failure.'}`)])
  }
}

export async function generateSvgImage(layout: KeyboardLayout, settings: ImageExportSettings,
  legendFont: LegendFontRenderSpec, options: { readonly embeddedStyle?: string; readonly fontTimeoutMs?: number;
    readonly pngDpi?: PngDpi; readonly pixelsPerU?: number; readonly signal?: AbortSignal;
    readonly fontLoadFailureCode?: ImageExportIssue['code']; readonly omitLegendsInFinal?: boolean;
    readonly additionalArtworkBounds?: Bounds;
    /** The font of the layout name and the author, when it is not the Legend Font. */
    readonly metadataFont?: LegendFontRenderSpec } = {}): Promise<SvgImageExportResult> {
  checkAbort(options.signal)
  const prepared = prepareImageExport(structuredClone(layout), settings, legendFont)
  if (!('visual' in prepared)) throw new ImageExportFailure(prepared.issues)
  const metadataFont = options.metadataFont ?? legendFont
  if (options.pngDpi !== undefined) {
    const preliminary = computePngRasterBounds(prepared.knownBounds, settings.padding, options.pngDpi, settings.aspectRatio)
    if (!preliminary) throw new ImageExportFailure([issue('image.invalid_resolution', 'PNG resolution or preliminary dimensions are invalid.', 'resolution')])
    if (!pngDimensionsWithinProductLimit(preliminary.width, preliminary.height)) throw new ImageExportFailure([issue('image.png_size_limit',
      `PNG dimensions ${preliminary.width} × ${preliminary.height}px exceed the product limit before font measurement.`,
      'dimensions', { width: preliminary.width, height: preliminary.height,
        maxLongEdge: PNG_MAX_LONG_EDGE, maxPixels: PNG_MAX_PIXELS })])
  }
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.setAttribute('inert', '')
  host.style.cssText = 'position:fixed;left:-100000px;top:-100000px;width:1px;height:1px;overflow:hidden;pointer-events:none;'
  document.body.append(host)
  const root: Root = createRoot(host)
  const measurementNamespace = `image-measure-${++measurementGeneration}`
  try {
    flushSync(() => root.render(<ExportSvg prepared={prepared} metadataFont={metadataFont} resourceNamespace={measurementNamespace}
      embeddedStyle={options.embeddedStyle} />))
    await waitForFonts(prepared, metadataFont, options.fontTimeoutMs ?? 5000, options.signal, options.fontLoadFailureCode)
    checkAbort(options.signal)
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    checkAbort(options.signal)
    const measurementSvg = host.querySelector('svg')
    if (!measurementSvg) throw new ImageExportFailure([issue('image.measurement_failed', 'The measurement SVG was not created.')])
    const measured = measureArtwork(measurementSvg, prepared.knownBounds)
    let artworkBounds = measured.bounds
    if (options.additionalArtworkBounds) artworkBounds = unionBounds(artworkBounds, options.additionalArtworkBounds)
    const metadataLayout = computeMetadataLayout(measurementSvg, artworkBounds, prepared)
    artworkBounds = metadataLayout.bounds
    const bounds = options.pngDpi === undefined
      ? finalizeImageBounds(artworkBounds, settings.padding, options.pixelsPerU, settings.aspectRatio)
      : computePngRasterBounds(artworkBounds, settings.padding, options.pngDpi, settings.aspectRatio)
    if (!bounds) throw new ImageExportFailure([issue('image.invalid_bounds', 'The measured image bounds or output dimensions are invalid.')])
    if (options.pngDpi !== undefined && !pngDimensionsWithinProductLimit(bounds.width, bounds.height)) {
      throw new ImageExportFailure([issue('image.png_size_limit',
        `PNG dimensions ${bounds.width} × ${bounds.height}px exceed the product limit.`,
        'dimensions', { width: bounds.width, height: bounds.height,
          maxLongEdge: PNG_MAX_LONG_EDGE, maxPixels: PNG_MAX_PIXELS })])
    }
    const finalVisual = options.omitLegendsInFinal
      ? { ...prepared.visual, keys: prepared.visual.keys.map(key => ({ ...key, legends: [] })) }
      : prepared.visual
    flushSync(() => root.render(<ExportSvg prepared={prepared} metadataFont={metadataFont} resourceNamespace="image-export-v1"
      bounds={bounds} embeddedStyle={options.embeddedStyle} metadataLayout={metadataLayout.blocks(bounds.viewBox)} finalVisual={finalVisual} />))
    const finalSvg = host.querySelector('svg')
    if (!finalSvg) throw new ImageExportFailure([issue('image.serialize_failed', 'The final SVG was not created.')])
    const svgText = serialize(finalSvg)
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8', endings: 'transparent' })
    const previewUrl = await decodePreview(blob, options.signal)
    return { blob, svgText, previewUrl, bounds, drawnBounds: measured.drawn, hasText: prepared.hasText, issues: prepared.issues }
  } finally {
    root.unmount()
    host.remove()
  }
}

export function releaseSvgImage(result: Pick<SvgImageExportResult, 'previewUrl'>) {
  URL.revokeObjectURL(result.previewUrl)
}
