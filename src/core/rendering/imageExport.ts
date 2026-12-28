import { computeSelectionBounds } from '../geometry/selection'
import type { Bounds } from '../geometry/rect'
import type { KeyboardLayout } from '../model/layout'
import { hasValidationErrors, validateKeyboardLayout } from '../validation/layout'
import { computeLayoutVisual } from './layoutVisual'
import type { LayoutVisualModel, LegendFontRenderSpec } from './types'
import type { DiagnosticMetadata } from '../diagnostic'

export interface ImageExportSettings {
  readonly padding: number
  readonly background: 'document' | 'transparent'
  readonly showGroups: boolean
  readonly showLegends: boolean
  readonly groupOpacity: number
  readonly showTitleInImage: boolean
  readonly showAuthorInImage: boolean
}

export type ImageExportIssueCode =
  | 'image.empty'
  | 'image.invalid_padding'
  | 'image.invalid_group_opacity'
  | 'image.invalid_text_character'
  | 'image.semantic_error'
  | 'image.font_load_failed'
  | 'image.font_load_timeout'
  | 'image.measurement_failed'
  | 'image.invalid_bounds'
  | 'image.serialize_failed'
  | 'image.decode_failed'
  | 'image.font_fetch_failed'
  | 'image.font_fetch_timeout'
  | 'image.font_license_blocked'
  | 'image.canvas_unavailable'
  | 'image.png_blob_failed'
  | 'image.invalid_resolution'
  | 'image.png_size_limit'
  | 'image.font_response_invalid'
  | 'image.font_decode_failed'
  | 'image.png_decode_failed'
  | 'image.png_dimension_mismatch'
  | 'image.font_unsupported_png'

export interface ImageExportIssue extends DiagnosticMetadata {
  readonly severity: 'error' | 'warning' | 'info'
  readonly code: ImageExportIssueCode | string
  readonly message: string
  readonly path: string
  readonly entityId?: string
}

export interface PreparedImageExport {
  readonly layout: KeyboardLayout
  readonly settings: ImageExportSettings
  readonly legendFont: LegendFontRenderSpec
  readonly visual: LayoutVisualModel
  readonly formalBounds: Bounds
  readonly hasLegendText: boolean
  readonly hasGroupText: boolean
  readonly titleText?: string
  readonly authorText?: string
  readonly hasMetadataText: boolean
  readonly hasText: boolean
  readonly issues: readonly ImageExportIssue[]
}

export const DEFAULT_IMAGE_PADDING_U = 0.5
export const SVG_PIXELS_PER_U = 128
/** The resolutions offered for a PNG, in dots per inch. Only the functions below turn them into other units. */
export const PNG_DPIS = [72, 150, 300] as const
export type PngDpi = (typeof PNG_DPIS)[number]
export const DEFAULT_PNG_DPI: PngDpi = 150
/** 1u is 19.05mm (core/units/measurement.ts) and an inch is 25.4mm. */
const INCHES_PER_U = 0.75
const METRES_PER_INCH = 0.0254
/** 54, 112.5 or 225: not always a whole number. */
export function pngPixelsPerU(dpi: PngDpi): number {
  return dpi * INCHES_PER_U
}
/** The whole number a PNG file states its resolution with. */
export function pngPixelsPerMetre(dpi: PngDpi): number {
  return Math.round(dpi / METRES_PER_INCH)
}
/** Safari on iOS has allowed 4096 × 4096 = 16,777,216 pixels in a canvas; no edge has a limit of its own there. */
export const PNG_MAX_LONG_EDGE = 8192
export const PNG_MAX_PIXELS = 16_000_000
export const IMAGE_METADATA_TOKENS = Object.freeze({
  titleFontSize: 0.32,
  authorFontSize: 0.16,
  fontFamily: 'Helvetica, Arial, sans-serif',
  fontWeight: 400,
  fontStyle: 'normal' as const,
  color: '#333333',
  lineHeight: 1.2,
  artworkGap: 0.25,
})
export const IMAGE_AUTHOR_PREFIX = 'Designed by '

export interface ImageOutputBounds {
  readonly artwork: Bounds
  readonly viewBox: Bounds
  readonly width: number
  readonly height: number
}

export function createInitialImageExportSettings(layout: KeyboardLayout): ImageExportSettings {
  return { padding: DEFAULT_IMAGE_PADDING_U, background: 'document', showGroups: layout.editor.showGroups,
    showLegends: true, groupOpacity: layout.editor.groupOpacity, showTitleInImage: false, showAuthorInImage: false }
}

export function imageSettingsIdentity(settings: ImageExportSettings): string {
  return [settings.padding, settings.background, settings.showGroups ? 1 : 0,
    settings.showLegends ? 1 : 0, settings.groupOpacity, settings.showTitleInImage ? 1 : 0,
    settings.showAuthorInImage ? 1 : 0].join('|')
}

export function legendFontIdentity(font: LegendFontRenderSpec): string {
  return [font.fontFamily, font.fontWeight, font.fontStyle, font.verticalOffsetEm ?? 0].join('|')
}

export function imageUsesLegendFont(layout: KeyboardLayout, settings: ImageExportSettings): boolean {
  return settings.showLegends && layout.keys.some(key => Object.values(key.legend.text)
    .some(text => text !== undefined && text.split('\n').some(line => line !== '')))
}

export type PngLegendRenderMethod = 'none' | 'embedded-svg' | 'canvas-legend'
export function pngLegendRenderMethod(layout: KeyboardLayout, settings: ImageExportSettings,
  presetId: string): PngLegendRenderMethod {
  if (!imageUsesLegendFont(layout, settings)) return 'none'
  return presetId === 'neo-retro' ? 'canvas-legend' : 'embedded-svg'
}

const loneSurrogate = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/

function textIsSafe(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    if (code <= 0x08 || code === 0x0b || code === 0x0c || (code >= 0x0e && code <= 0x1f)) return false
  }
  return !loneSurrogate.test(value)
}

function textIssues(layout: KeyboardLayout, settings: ImageExportSettings): ImageExportIssue[] {
  const issues: ImageExportIssue[] = []
  if (settings.showLegends) layout.keys.forEach((key, keyIndex) => {
    for (const [position, text] of Object.entries(key.legend.text)) {
      if (text !== undefined && !textIsSafe(text)) issues.push({ severity: 'error', code: 'image.invalid_text_character',
        path: `keys[${keyIndex}].legend.text.${position}`, entityId: key.id,
        message: 'Image text contains a character that cannot be represented safely in XML.' })
    }
  })
  if (settings.showGroups) layout.groups.forEach((group, groupIndex) => {
    if (!textIsSafe(group.name)) issues.push({ severity: 'error', code: 'image.invalid_text_character',
      path: `groups[${groupIndex}].name`, entityId: group.id,
      message: 'Image text contains a character that cannot be represented safely in XML.' })
  })
  for (const [field, enabled] of [['name', settings.showTitleInImage], ['author', settings.showAuthorInImage]] as const) {
    const value = layout.metadata[field]
    if (enabled && value !== undefined && value.trim().length > 0 && !textIsSafe(value)) issues.push({
      severity: 'error', code: 'image.invalid_text_character', path: `metadata.${field}`,
      message: 'Image metadata text contains a character that cannot be represented safely in XML.',
    })
  }
  return issues
}

/** Whitespace-only metadata has no painted block; a non-empty value is returned byte-for-byte. */
export function metadataTextForImage(value: string | undefined, enabled: boolean): string | undefined {
  return enabled && value !== undefined && value.trim().length > 0 ? value : undefined
}

/** Export presentation only. The Formal author value is never parsed, trimmed, or rewritten. */
export function authorTextForImage(value: string | undefined, enabled: boolean): string | undefined {
  const raw = metadataTextForImage(value, enabled)
  return raw === undefined ? undefined : IMAGE_AUTHOR_PREFIX + raw
}

/** Display line splitting never mutates the Formal metadata string. */
export function imageTextLines(value: string): readonly string[] {
  return value.split(/\r\n|\r|\n/)
}

export function prepareImageExport(layout: KeyboardLayout, settings: ImageExportSettings,
  legendFont: LegendFontRenderSpec): PreparedImageExport | { readonly issues: readonly ImageExportIssue[] } {
  const issues: ImageExportIssue[] = []
  if (layout.keys.length === 0) issues.push({ severity: 'error', code: 'image.empty', path: 'keys',
    message: 'There are no keys to export as an image.' })
  if (!Number.isFinite(settings.padding) || settings.padding < 0) issues.push({ severity: 'error',
    code: 'image.invalid_padding', path: 'settings.padding', message: 'Image padding must be a finite number greater than or equal to zero.' })
  if (!Number.isFinite(settings.groupOpacity) || settings.groupOpacity < 0 || settings.groupOpacity > 1) issues.push({ severity: 'error',
    code: 'image.invalid_group_opacity', path: 'settings.groupOpacity', message: 'Group color strength must be a finite number from zero to one.' })
  const semantic = validateKeyboardLayout(layout)
  issues.push(...semantic.map(issue => ({ ...issue })))
  issues.push(...textIssues(layout, settings))
  if (hasValidationErrors(semantic) || issues.some(issue => issue.severity === 'error')) return { issues }
  const formalBounds = computeSelectionBounds(layout.keys)
  if (!formalBounds) return { issues: [{ severity: 'error', code: 'image.invalid_bounds', path: 'keys',
    message: 'Image bounds could not be determined.' }] }
  const visual = computeLayoutVisual(layout, { legendFont, showBackground: settings.background === 'document',
    showGroups: settings.showGroups, groupOpacity: settings.groupOpacity, showLegends: settings.showLegends })
  const hasLegendText = visual.keys.some(key => key.legends.some(legend => legend.lines.some(line => line.text !== '')))
  const hasGroupText = visual.groups.some(group => group.label !== undefined && group.label.text !== '')
  const titleText = metadataTextForImage(layout.metadata.name, settings.showTitleInImage)
  const authorText = authorTextForImage(layout.metadata.author, settings.showAuthorInImage)
  const hasMetadataText = titleText !== undefined || authorText !== undefined
  return { layout, settings, legendFont, visual, formalBounds, hasLegendText, hasGroupText,
    titleText, authorText, hasMetadataText, hasText: hasLegendText || hasGroupText || hasMetadataText, issues }
}

export function unionBounds(first: Bounds, second: Bounds): Bounds {
  return { minX: Math.min(first.minX, second.minX), minY: Math.min(first.minY, second.minY),
    maxX: Math.max(first.maxX, second.maxX), maxY: Math.max(first.maxY, second.maxY) }
}

/**
 * The image edges are kept on a grid of 1/10000 u (0.0128 px at 128 px/u, 0.0225 px at 225 px/u).
 * Measured boxes are single-precision floats and padding is any decimal the user typed, so the
 * raw edges carry noise such as 4.0000003 that showed up as 536.0000038 px, or as one extra PNG
 * pixel after Math.ceil. Edges move outward to the grid, so nothing painted is cut; an edge
 * within IMAGE_EDGE_TOLERANCE_U past a grid line is float noise and stays on that line. The grid
 * holds the drawn edges of the renderer (half a 0.015 u group stroke is 0.0075 u), so a layout
 * whose edges are already exact keeps its place to the pixel.
 */
export const IMAGE_EDGE_GRID_PER_U = 10000
export const IMAGE_EDGE_TOLERANCE_U = 1e-5

function gridFloor(value: number): number {
  return Math.floor(value * IMAGE_EDGE_GRID_PER_U + IMAGE_EDGE_TOLERANCE_U * IMAGE_EDGE_GRID_PER_U)
}

function gridCeil(value: number): number {
  return Math.ceil(value * IMAGE_EDGE_GRID_PER_U - IMAGE_EDGE_TOLERANCE_U * IMAGE_EDGE_GRID_PER_U)
}

/** Grid steps between two edges that finalizeImageBounds already put on the grid. */
function gridSpan(min: number, max: number): number {
  return Math.round((max - min) * IMAGE_EDGE_GRID_PER_U)
}

/** `pixelsPerU` is only the size the image is given; the edges do not depend on it. */
export function finalizeImageBounds(artworkBounds: Bounds, padding: number,
  pixelsPerU = SVG_PIXELS_PER_U): ImageOutputBounds | undefined {
  const values = [artworkBounds.minX, artworkBounds.minY, artworkBounds.maxX, artworkBounds.maxY, padding]
  if (values.some(value => !Number.isFinite(value)) || padding < 0
    || artworkBounds.maxX <= artworkBounds.minX || artworkBounds.maxY <= artworkBounds.minY) return undefined
  const grid = { minX: gridFloor(artworkBounds.minX - padding), minY: gridFloor(artworkBounds.minY - padding),
    maxX: gridCeil(artworkBounds.maxX + padding), maxY: gridCeil(artworkBounds.maxY + padding) }
  const viewBox = { minX: grid.minX / IMAGE_EDGE_GRID_PER_U, minY: grid.minY / IMAGE_EDGE_GRID_PER_U,
    maxX: grid.maxX / IMAGE_EDGE_GRID_PER_U, maxY: grid.maxY / IMAGE_EDGE_GRID_PER_U }
  // Integer grid steps times px/u, divided once: an exact size such as 4 u gives exactly 512.
  const width = (grid.maxX - grid.minX) * pixelsPerU / IMAGE_EDGE_GRID_PER_U
  const height = (grid.maxY - grid.minY) * pixelsPerU / IMAGE_EDGE_GRID_PER_U
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return undefined
  return { artwork: artworkBounds, viewBox, width, height }
}

/** Pixel dimensions expand only the right/bottom edge; geometry and the common px/u scale stay unchanged. */
export function computePngRasterBounds(artworkBounds: Bounds, padding: number,
  dpi: PngDpi): ImageOutputBounds | undefined {
  if (!PNG_DPIS.includes(dpi)) return undefined
  const pixelsPerU = pngPixelsPerU(dpi)
  const base = finalizeImageBounds(artworkBounds, padding)
  if (!base) return undefined
  const width = Math.ceil(gridSpan(base.viewBox.minX, base.viewBox.maxX) * pixelsPerU / IMAGE_EDGE_GRID_PER_U)
  const height = Math.ceil(gridSpan(base.viewBox.minY, base.viewBox.maxY) * pixelsPerU / IMAGE_EDGE_GRID_PER_U)
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0) return undefined
  const viewBox = { ...base.viewBox, maxX: base.viewBox.minX + width / pixelsPerU,
    maxY: base.viewBox.minY + height / pixelsPerU }
  if (![viewBox.maxX, viewBox.maxY].every(Number.isFinite)) return undefined
  return { artwork: artworkBounds, viewBox, width, height }
}

/** viewBox attribute text; the subtraction for its size must not bring float noise back. */
export function imageViewBoxAttribute(viewBox: Bounds): string {
  const clean = (value: number) => Math.round(value * 1e9) / 1e9
  return [viewBox.minX, viewBox.minY, viewBox.maxX - viewBox.minX, viewBox.maxY - viewBox.minY].map(clean).join(' ')
}

/** Pixel sizes for people: at most two decimals, trailing zeros dropped (536.125 → 536.13, 512 → 512). */
export function formatImagePixels(value: number): string {
  return String(Math.round(value * 100) / 100)
}

/**
 * The measurement SVG lays text out at the export scale. Chromium sizes the font of SVG text
 * by the on-screen scale; at 1 px/u a legend is about 0.3 px tall and its box comes back
 * far larger than the glyphs, which added padding the settings never asked for.
 */
export function measurementImageBounds(formalBounds: Bounds): { readonly viewBox: string; readonly width: number; readonly height: number } {
  const width = (formalBounds.maxX - formalBounds.minX) * SVG_PIXELS_PER_U
  const height = (formalBounds.maxY - formalBounds.minY) * SVG_PIXELS_PER_U
  return { viewBox: imageViewBoxAttribute(formalBounds), width, height }
}

export function pngDimensionsWithinProductLimit(width: number, height: number): boolean {
  return Number.isSafeInteger(width) && Number.isSafeInteger(height) && width > 0 && height > 0
    && Math.max(width, height) <= PNG_MAX_LONG_EDGE && width * height <= PNG_MAX_PIXELS
}
