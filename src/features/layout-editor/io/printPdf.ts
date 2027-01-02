/**
 * Actual-size PDF of a layout, in three steps: preparePrintArtwork once per layout, settings and font,
 * layoutPrintArtwork for each paper and orientation (instant), createPrintPdf for the file.
 * Meant to be loaded with a dynamic import: it brings the PDF writer along.
 */
import type { Bounds } from '../../../core/geometry/rect'
import type { KeyboardLayout } from '../../../core/model/layout'
import { deflate } from '../../../core/print/deflate'
import { layoutPrintPages, printPixelsToMm } from '../../../core/print/pageLayout'
import type { PrintLayout, PrintLayoutInput, PrintLayoutResult } from '../../../core/print/pageLayout'
import { printPageMarks } from '../../../core/print/pageMarks'
import { writePdf } from '../../../core/print/pdfDocument'
import type { PdfImage, PdfPage } from '../../../core/print/pdfDocument'
import { finalizeImageBounds, IMAGE_METADATA_SYSTEM_FONT, INITIAL_IMAGE_CASE, INITIAL_IMAGE_DESK, legendFontText, pngLegendRenderMethod, prepareImageExport } from '../../../core/rendering/imageExport'
import type { ImageExportIssue, ImageExportSettings } from '../../../core/rendering/imageExport'
import { uToMm } from '../../../core/units/measurement'
import { legendFontRenderSpec } from '../../../shared/legend-fonts/registry'
import type { LegendFontPreset } from '../../../shared/legend-fonts/registry'
import { embeddedFontCss } from './pngImageExport'
import { loadLayoutNameFont, paintLayoutName } from './printLayoutName'
import { generateSvgImage, ImageExportFailure } from './svgImageExport'

/** A layout ready to be put on pages. It holds no object URL, so there is nothing to release. */
export interface PrintArtwork {
  readonly svg: Blob
  /** What the SVG shows, in mm: `content` with the background around it. */
  readonly bounds: Bounds
  /** What is put on the pages, in mm. The background around it is cut off where the pages end. */
  readonly content: Bounds
  /** Where something is drawn, in mm: pages without any of it are left out. */
  readonly drawn?: readonly Bounds[]
  readonly layoutName: string
  readonly issues: readonly ImageExportIssue[]
}

/** The SVG's own size, so that browsers which rasterize it at that size first lose no sharpness. */
const PIXELS_PER_U = Math.round(uToMm(1) / printPixelsToMm(1))
/** Added around everything drawn before pages are left out: a glyph can reach past its measured box. */
const DRAWN_MARGIN_MM = 1
/** Background around the artwork, so that it does not end right at the outermost keys. */
const BACKGROUND_MARGIN_U = 1

function failure(code: ImageExportIssue['code'], message: string, path: string): ImageExportFailure {
  return new ImageExportFailure([{ severity: 'error', code, message, path }])
}

function checkAbort(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException('PDF generation was cancelled.', 'AbortError')
}

/** Rejects as soon as `signal` aborts, or with `late` when `promise` takes too long. */
function settle<T>(promise: Promise<T>, timeoutMs: number, late: Error, signal?: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(new DOMException('PDF generation was cancelled.', 'AbortError'))
    const timer = window.setTimeout(() => reject(late), timeoutMs)
    signal?.addEventListener('abort', abort, { once: true })
    promise.then(resolve, reject).finally(() => { window.clearTimeout(timer); signal?.removeEventListener('abort', abort) })
  })
}

function boundsToMm({ minX, minY, maxX, maxY }: Bounds, margin = 0): Bounds {
  return { minX: uToMm(minX) - margin, minY: uToMm(minY) - margin, maxX: uToMm(maxX) + margin, maxY: uToMm(maxY) + margin }
}

/** The image settings as a print uses them: padding only for a background, no aspect ratio, and the name goes under the artwork, not into it. */
export function printImageSettings(settings: ImageExportSettings): ImageExportSettings {
  return { ...settings, padding: settings.background === 'document' ? BACKGROUND_MARGIN_U : 0, showTitleInImage: false, showAuthorInImage: false, partStyle: 'outline', showBoards: true,
    aspectRatio: 'auto', case: INITIAL_IMAGE_CASE, desk: INITIAL_IMAGE_DESK }
}

/** `settings.background` 'transparent' leaves the paper white; 'document' colours the artwork's rectangle and 1u around it. */
export async function preparePrintArtwork(layout: KeyboardLayout, imageSettings: ImageExportSettings, preset: LegendFontPreset,
  options: { readonly signal?: AbortSignal; readonly timeoutMs?: number; readonly generateSvg?: typeof generateSvgImage;
    readonly fontCss?: typeof embeddedFontCss } = {}): Promise<PrintArtwork> {
  const { signal, timeoutMs = 10000 } = options
  checkAbort(signal)
  const settings = printImageSettings(imageSettings)
  // A font that must not be embedded is refused below for legends; group names alone are then in the system's.
  const font = preset.canEmbedInSvg ? legendFontRenderSpec(preset) : IMAGE_METADATA_SYSTEM_FONT
  const prepared = prepareImageExport(structuredClone(layout), settings, font)
  if (!('visual' in prepared)) throw new ImageExportFailure(prepared.issues)
  if (prepared.hasLegendText && (pngLegendRenderMethod(layout, settings, preset.id) === 'canvas-legend' || !preset.canEmbedInSvg)) {
    throw failure('image.font_unsupported_png', 'The selected Legend Font cannot be used in a PDF. Choose another font or hide legends.', 'font')
  }
  const embeddedStyle = preset.canEmbedInSvg && (prepared.hasLegendText || prepared.hasGroupText)
    ? await (options.fontCss ?? embeddedFontCss)(preset, legendFontText(prepared.visual), timeoutMs, signal) : undefined
  const svg = await (options.generateSvg ?? generateSvgImage)(layout, settings, font, { embeddedStyle, fontTimeoutMs: timeoutMs, signal,
    pixelsPerU: PIXELS_PER_U, fontLoadFailureCode: 'image.font_decode_failed' })
  URL.revokeObjectURL(svg.previewUrl)
  // The same edges as without the background, so that it changes neither the pages nor the place of a key.
  const content = finalizeImageBounds(svg.bounds.artwork, 0)?.viewBox ?? svg.bounds.viewBox
  return { svg: svg.blob, bounds: boundsToMm(svg.bounds.viewBox), content: boundsToMm(content), drawn: svg.drawnBounds?.map(bounds => boundsToMm(bounds, DRAWN_MARGIN_MM)),
    layoutName: layout.metadata.name, issues: svg.issues }
}

export function layoutPrintArtwork(artwork: PrintArtwork, page: Pick<PrintLayoutInput, 'paper' | 'orientation'>): PrintLayoutResult {
  return layoutPrintPages({ ...page, artwork: artwork.content, drawn: artwork.drawn })
}

/** Whole pixels that cover `mm`; the last one may reach a fraction of a pixel further. */
function pixelsFor(mm: number): number {
  return Math.ceil(mm / printPixelsToMm(1) - 1e-6)
}

/** One canvas for every image of the file. Each is painted on white and leaves only its compressed pixels. */
function createPainter(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw failure('image.canvas_unavailable', 'A 2D canvas context is unavailable.', 'canvas')
  let rgb = new Uint8Array()
  return async (area: Bounds, paint: (context: CanvasRenderingContext2D, width: number, height: number) => void): Promise<PdfImage> => {
    const width = pixelsFor(area.maxX - area.minX), height = pixelsFor(area.maxY - area.minY)
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height }
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, width, height)
    paint(context, width, height)
    const rgba = context.getImageData(0, 0, width, height).data
    // A canvas the browser had no memory for reads as transparent black, which would print as a black page.
    if (rgba[3] !== 255) throw failure('image.canvas_unavailable', 'The canvas could not be painted.', 'canvas')
    if (rgb.length !== width * height * 3) rgb = new Uint8Array(width * height * 3)
    for (let source = 0, target = 0; source < rgba.length; source += 4, target += 3) {
      rgb[target] = rgba[source]
      rgb[target + 1] = rgba[source + 1]
      rgb[target + 2] = rgba[source + 2]
    }
    return { deflatedRgb: await deflate(rgb), widthPx: width, heightPx: height, x: area.minX, y: area.minY,
      width: printPixelsToMm(width), height: printPixelsToMm(height) }
  }
}

async function decodeArtwork(image: HTMLImageElement, url: string, timeoutMs: number, signal?: AbortSignal) {
  image.src = url
  const failed = failure('image.decode_failed', 'The artwork SVG could not be decoded.', 'image')
  try {
    await settle(image.decode(), timeoutMs, failed, signal)
  } catch {
    checkAbort(signal)
    throw failed
  }
}

export interface CreatePrintPdfOptions {
  readonly signal?: AbortSignal
  readonly timeoutMs?: number
  /** Called when page `page` (from 1) of `total` is begun. */
  readonly onProgress?: (page: number, total: number) => void
  readonly createCanvas?: () => HTMLCanvasElement
  readonly createImage?: () => HTMLImageElement
}

/** `layout` is the result of layoutPrintArtwork for this artwork. */
export async function createPrintPdf(artwork: PrintArtwork, layout: PrintLayout, options: CreatePrintPdfOptions = {}): Promise<Blob> {
  const { signal, timeoutMs = 10000 } = options
  checkAbort(signal)
  const canvas = options.createCanvas?.() ?? document.createElement('canvas')
  const image = options.createImage?.() ?? new Image()
  const url = URL.createObjectURL(artwork.svg)
  try {
    await decodeArtwork(image, url, timeoutMs, signal)
    const paintImage = createPainter(canvas)
    const marks = printPageMarks(layout, artwork.layoutName)
    const nameArea = marks[0]?.nameArea
    let nameImage: PdfImage | undefined
    if (nameArea) {
      // Without its font the name is drawn in the system's, as on the page: no reason to give up the PDF.
      await settle(loadLayoutNameFont(artwork.layoutName), timeoutMs, new Error('Font loading timed out.'), signal).catch(() => checkAbort(signal))
      nameImage = await paintImage(nameArea, (context, width, height) => paintLayoutName(context, artwork.layoutName, width, height))
    }
    const pages: PdfPage[] = []
    for (const [index, page] of layout.pages.entries()) {
      checkAbort(signal)
      options.onProgress?.(index + 1, layout.pages.length)
      const toPixels = (mm: number) => mm / printPixelsToMm(1)
      const pageImage = await paintImage(layout.artworkArea, context => context.drawImage(image,
        toPixels(artwork.bounds.minX - page.artwork.minX), toPixels(artwork.bounds.minY - page.artwork.minY),
        toPixels(artwork.bounds.maxX - artwork.bounds.minX), toPixels(artwork.bounds.maxY - artwork.bounds.minY)))
      const { lines, texts } = marks[index]
      pages.push({ width: layout.pageWidth, height: layout.pageHeight, images: nameImage ? [pageImage, nameImage] : [pageImage], lines, texts })
    }
    checkAbort(signal)
    return new Blob([writePdf(pages, artwork.layoutName)], { type: 'application/pdf' })
  } catch (error) {
    checkAbort(signal)
    if (error instanceof ImageExportFailure) throw error
    throw failure('image.serialize_failed', `The PDF could not be made: ${error instanceof Error ? error.message : 'Unexpected failure.'}`, 'pdf')
  } finally {
    // Gives the memory back at once; some browsers keep the pixels of a dropped canvas for long.
    canvas.width = 0
    canvas.height = 0
    image.removeAttribute('src')
    URL.revokeObjectURL(url)
  }
}
