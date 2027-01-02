import { computeSelectionBounds } from '../geometry/selection'
import type { Bounds } from '../geometry/rect'
import { isPart, layoutItems } from '../model/items'
import type { KeyboardLayout } from '../model/layout'
import { hasValidationErrors, validateKeyboardLayout } from '../validation/layout'
import { automaticCaseColor } from './caseColor'
import type { CaseSelection } from './caseVisual'
import { contrastRatio, resolveRenderColor } from './color'
import type { DeskScene } from './deskScene'
import { computeLayoutVisual } from './layoutVisual'
import { DEFAULT_LEGEND_FONT, DEFAULT_RENDER_TOKENS } from './tokens'
import type { LayoutVisualModel, LegendFontRenderSpec } from './types'
import type { DiagnosticMetadata } from '../diagnostic'

/** Width : height of the image. 'auto' is as large as what is drawn and the padding. */
export const IMAGE_ASPECT_RATIOS = ['auto', '1:1', '4:3', '16:9'] as const
export type ImageAspectRatio = (typeof IMAGE_ASPECT_RATIOS)[number]
const ASPECT_RATIO_PARTS: Record<Exclude<ImageAspectRatio, 'auto'>, { readonly width: number; readonly height: number }> = {
  '1:1': { width: 1, height: 1 }, '4:3': { width: 4, height: 3 }, '16:9': { width: 16, height: 9 },
}

/** The frame around the keys that looks like the case of a keyboard. */
export interface ImageCaseSettings extends CaseSelection {
  readonly show: boolean
  /** Left out, it follows the colour of the keys. */
  readonly color?: string
}
export const INITIAL_IMAGE_CASE: ImageCaseSettings = Object.freeze({ show: false, range: 'auto', tagIds: Object.freeze([]) })

export const DESK_COLORS = ['light-wood', 'dark-wood', 'white', 'black'] as const
export type DeskColor = (typeof DESK_COLORS)[number]
/** Width x depth of the desk mat in mm. */
export const DESK_MATS = ['600x300', '800x300', '800x400', '900x400'] as const
export type DeskMat = (typeof DESK_MATS)[number]
export const DESK_ASPECT_RATIOS = ['1:1', '4:3', '16:9'] as const satisfies readonly ImageAspectRatio[]
/** The widths offered for a PNG with a desk, in pixels. The height follows from the aspect ratio. */
export const DESK_PNG_WIDTHS = [1920, 2560, 3840] as const
export type DeskPngWidth = (typeof DESK_PNG_WIDTHS)[number]
export const DEFAULT_DESK_PNG_WIDTH: DeskPngWidth = 1920

/** The keyboard on a mat on a desk, seen from above, instead of on a plain background. */
export interface ImageDeskSettings {
  readonly show: boolean
  readonly color: DeskColor
  readonly mat: DeskMat
  readonly mouse: boolean
  /** Its own: the one of a plain image stays as it was. */
  readonly aspectRatio: (typeof DESK_ASPECT_RATIOS)[number]
}
export const INITIAL_IMAGE_DESK: ImageDeskSettings = Object.freeze({ show: false, color: 'light-wood', mat: '600x300', mouse: true, aspectRatio: '16:9' })

export interface ImageExportSettings {
  readonly padding: number
  readonly background: 'document' | 'transparent'
  readonly showGroups: boolean
  readonly showLegends: boolean
  readonly groupOpacity: number
  readonly showTitleInImage: boolean
  readonly showAuthorInImage: boolean
  /** Left out, it is 'auto'. */
  readonly aspectRatio?: ImageAspectRatio
  /** Left out, there is no case. */
  readonly case?: ImageCaseSettings
  /** Left out, parts are 'drawn'. A print shows the outline and the middle of a knob. */
  readonly partStyle?: 'drawn' | 'outline'
  /** Left out, boards are not drawn. A case goes around them all the same. */
  readonly showBoards?: boolean
  /** Left out, there is no desk. With one, the padding, the background and the aspect ratio above do not count. */
  readonly desk?: ImageDeskSettings
}

/** Code that is loaded only for the images that need it (features/layout-editor/io/imageExportParts.ts). */
export interface ImageExportParts {
  readonly caseVisual?: Pick<typeof import('./caseVisual'), 'computeCaseVisuals'>
  readonly deskScene?: Pick<typeof import('./deskScene'), 'computeDeskScene' | 'placeDeskName'>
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
  | 'image.code_load_failed'

export interface ImageExportIssue extends DiagnosticMetadata {
  readonly severity: 'error' | 'warning' | 'info'
  readonly code: ImageExportIssueCode | string
  readonly message: string
  readonly path: string
  readonly entityId?: string
}

export interface PreparedImageExport {
  readonly layout: KeyboardLayout
  /** Those that count: with a desk, its aspect ratio, no padding and the background of the layout. */
  readonly settings: ImageExportSettings
  readonly legendFont: LegendFontRenderSpec
  readonly visual: LayoutVisualModel
  readonly formalBounds: Bounds
  /** The keys and the cases: known without measuring, and drawn at least this far. */
  readonly knownBounds: Bounds
  readonly desk?: DeskScene
  readonly hasLegendText: boolean
  readonly hasGroupText: boolean
  readonly titleText?: string
  readonly authorText?: string
  /** The colour of the layout name and the author, readable on the background. */
  readonly metadataColor: string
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
  authorFontSize: 0.2,
  color: '#333333',
  lightColor: '#F2F2F2',
  /** Below it, neither colour above is used, but black or white. */
  minimumContrast: 4.5,
  lineHeight: 1.2,
  /** Room above the first baseline and below the last, in em: every Legend Font keeps Ä, g and kana within it. */
  ascent: .96,
  descent: .32,
  artworkGap: 0.25,
})
/** The layout name and the author in a PNG whose Legend Font must not be embedded (Neo Retro). */
export const IMAGE_METADATA_SYSTEM_FONT: LegendFontRenderSpec = DEFAULT_LEGEND_FONT
export const IMAGE_AUTHOR_PREFIX = 'Designed by '

export interface ImageOutputBounds {
  readonly artwork: Bounds
  readonly viewBox: Bounds
  readonly width: number
  readonly height: number
}

export function createInitialImageExportSettings(layout: KeyboardLayout): ImageExportSettings {
  return { padding: DEFAULT_IMAGE_PADDING_U, background: 'document', showGroups: layout.editor.showGroups,
    showLegends: true, groupOpacity: layout.editor.groupOpacity, showTitleInImage: false, showAuthorInImage: false, aspectRatio: 'auto',
    case: INITIAL_IMAGE_CASE, desk: INITIAL_IMAGE_DESK }
}

/** Nothing while no case is drawn, so that its other settings do not make an image old that has none. */
function caseIdentity(settings: ImageExportSettings): string[] {
  const frame = settings.case
  if (!frame?.show || frame.range === 'tags' && frame.tagIds.length === 0) return []
  return ['case:' + JSON.stringify([frame.range === 'auto' ? 'auto' : [...frame.tagIds].sort(), frame.color ?? 'auto'])]
}

function deskIdentity({ desk }: ImageExportSettings): string[] {
  return desk?.show ? ['desk:' + [desk.color, desk.mat, desk.mouse ? 1 : 0, desk.aspectRatio].join(',')] : []
}

export function imageSettingsIdentity(settings: ImageExportSettings): string {
  return [settings.padding, settings.background, settings.showGroups ? 1 : 0,
    settings.showLegends ? 1 : 0, settings.groupOpacity, settings.showTitleInImage ? 1 : 0,
    settings.showAuthorInImage ? 1 : 0, ...(settings.showBoards ? ['boards'] : []),
    ...(settings.aspectRatio && settings.aspectRatio !== 'auto' ? [settings.aspectRatio] : []),
    ...caseIdentity(settings), ...deskIdentity(settings)].join('|')
}

export function legendFontIdentity(font: LegendFontRenderSpec): string {
  return [font.fontFamily, font.fontWeight, font.fontStyle, font.verticalOffsetEm ?? 0].join('|')
}

function showsKeyLegends(layout: KeyboardLayout, settings: ImageExportSettings): boolean {
  return settings.showLegends && layout.keys.some(key => Object.values(key.legend.text)
    .some(text => text !== undefined && text.split('\n').some(line => line !== '')))
}

function showsGroupNames(layout: KeyboardLayout, settings: ImageExportSettings): boolean {
  return settings.showGroups && layout.groups.some(group => group.name !== '' && layoutItems(layout).some(item => item.groupId === group.id))
}

/** Whether key legends, group names, the layout name or the author are drawn: all of them use the Legend Font. */
export function imageUsesLegendFont(layout: KeyboardLayout, settings: ImageExportSettings): boolean {
  return showsKeyLegends(layout, settings) || showsGroupNames(layout, settings)
    || metadataTextForImage(layout.metadata.name, settings.showTitleInImage) !== undefined
    || metadataTextForImage(layout.metadata.author, settings.showAuthorInImage) !== undefined
}

/** The text drawn in the Legend Font: key legends and group names. */
export function legendFontText(visual: LayoutVisualModel): string {
  return [...visual.keys.flatMap(key => key.legends.flatMap(legend => legend.lines.map(line => line.text))),
    ...visual.groups.map(group => group.label?.text ?? '')].join('\n')
}

export type PngLegendRenderMethod = 'none' | 'embedded-svg' | 'canvas-legend'
export function pngLegendRenderMethod(layout: KeyboardLayout, settings: ImageExportSettings,
  presetId: string): PngLegendRenderMethod {
  // Neo Retro draws key legends and group names; the layout name and the author are in IMAGE_METADATA_SYSTEM_FONT then.
  if (presetId === 'neo-retro') return showsKeyLegends(layout, settings) || showsGroupNames(layout, settings) ? 'canvas-legend' : 'none'
  return imageUsesLegendFont(layout, settings) ? 'embedded-svg' : 'none'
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
  if (settings.showBoards) layout.parts.forEach((part, index) => {
    if (part.kind === 'board' && part.label !== undefined && !textIsSafe(part.label)) issues.push({ severity: 'error', code: 'image.invalid_text_character',
      path: `parts[${index}].label`, entityId: part.id,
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

/** The usual dark grey, or a light one on a dark background; black or white on a middle tone where neither can be read well. */
export function metadataTextColor(settings: ImageExportSettings, backgroundColor: string): string {
  const { color, lightColor, minimumContrast } = IMAGE_METADATA_TOKENS
  if (settings.background === 'transparent') return color
  const readable = [color, lightColor].find(candidate => contrastRatio(candidate, backgroundColor) >= minimumContrast)
  return readable ?? (contrastRatio('#000000', backgroundColor) >= contrastRatio('#FFFFFF', backgroundColor) ? '#000000' : '#FFFFFF')
}

function imageBackground(layout: KeyboardLayout, settings: ImageExportSettings): string | undefined {
  return settings.background === 'transparent' ? undefined
    : resolveRenderColor(layout.appearance.backgroundColor, DEFAULT_RENDER_TOKENS.colors.background).value
}

/** The mat has the colour of the layout's background and is never transparent; the image is as large as the mat needs. */
function settingsThatCount(settings: ImageExportSettings): ImageExportSettings {
  return settings.desk?.show ? { ...settings, padding: 0, background: 'document', aspectRatio: settings.desk.aspectRatio } : settings
}

/** The colour a case has while none is chosen. */
export function imageCaseColor(layout: KeyboardLayout, chosen: ImageExportSettings): string {
  const settings = settingsThatCount(chosen)
  return settings.case?.color ?? automaticCaseColor(computeLayoutVisual(layout, { showGroups: settings.showGroups,
    groupOpacity: settings.groupOpacity, showLegends: false }).keys, imageBackground(layout, settings))
}

/** Display line splitting never mutates the Formal metadata string. */
export function imageTextLines(value: string): readonly string[] {
  return value.split(/\r\n|\r|\n/)
}

/** `parts` has to hold what the settings ask for: the shape of a case, the desk. */
export function prepareImageExport(layout: KeyboardLayout, chosen: ImageExportSettings,
  legendFont: LegendFontRenderSpec, parts: ImageExportParts = {}): PreparedImageExport | { readonly issues: readonly ImageExportIssue[] } {
  if (chosen.case?.show && !parts.caseVisual || chosen.desk?.show && !parts.deskScene) throw new Error('The code for the case or the desk is not loaded.')
  const settings = settingsThatCount(chosen)
  const issues: ImageExportIssue[] = []
  const items = layoutItems(layout), showBoards = settings.showBoards ?? false
  const drawn = items.filter(item => showBoards || !isPart(item) || item.kind !== 'board')
  if (drawn.length === 0) issues.push({ severity: 'error', code: 'image.empty', path: 'keys',
    message: 'There are no keys or parts to export as an image.' })
  if (!Number.isFinite(settings.padding) || settings.padding < 0) issues.push({ severity: 'error',
    code: 'image.invalid_padding', path: 'settings.padding', message: 'Image padding must be a finite number greater than or equal to zero.' })
  if (!Number.isFinite(settings.groupOpacity) || settings.groupOpacity < 0 || settings.groupOpacity > 1) issues.push({ severity: 'error',
    code: 'image.invalid_group_opacity', path: 'settings.groupOpacity', message: 'Group color strength must be a finite number from zero to one.' })
  const semantic = validateKeyboardLayout(layout)
  issues.push(...semantic.map(issue => ({ ...issue })))
  issues.push(...textIssues(layout, settings))
  if (hasValidationErrors(semantic) || issues.some(issue => issue.severity === 'error')) return { issues }
  const formalBounds = computeSelectionBounds(drawn)
  if (!formalBounds) return { issues: [{ severity: 'error', code: 'image.invalid_bounds', path: 'keys',
    message: 'Image bounds could not be determined.' }] }
  const plainVisual = computeLayoutVisual(layout, { legendFont, showBackground: settings.background === 'document',
    showGroups: settings.showGroups, groupOpacity: settings.groupOpacity, showLegends: settings.showLegends, partStyle: settings.partStyle, showBoards })
  const cases = settings.case?.show ? parts.caseVisual!.computeCaseVisuals(layout, settings.case,
    settings.case.color ?? automaticCaseColor(plainVisual.keys, imageBackground(layout, settings))) : []
  const visual = cases.length ? { ...plainVisual, cases } : plainVisual
  const knownBounds = cases.reduce((bounds, item) => unionBounds(bounds, item.bounds), formalBounds)
  const matColor = resolveRenderColor(layout.appearance.backgroundColor, DEFAULT_RENDER_TOKENS.colors.background).value
  const titleText = metadataTextForImage(layout.metadata.name, settings.showTitleInImage)
  const authorText = authorTextForImage(layout.metadata.author, settings.showAuthorInImage)
  const inCase = (tagIds: readonly string[]) => settings.case?.range === 'auto' || tagIds.some(id => settings.case?.tagIds.includes(id))
  const desk = settings.desk?.show ? parts.deskScene!.computeDeskScene({ layout, parts: plainVisual.parts, settings: settings.desk, keys: plainVisual.keys, cases,
    looseIds: new Set(items.filter(item => !cases.length || !inCase(item.tagIds)).map(item => item.id)), keyboard: knownBounds, matColor,
    titleLines: titleText === undefined ? 0 : imageTextLines(titleText).length, authorLines: authorText === undefined ? 0 : imageTextLines(authorText).length }) : undefined
  const hasLegendText = visual.keys.some(key => key.legends.some(legend => legend.lines.some(line => line.text !== '')))
  const hasGroupText = visual.groups.some(group => group.label !== undefined && group.label.text !== '')
  const hasMetadataText = titleText !== undefined || authorText !== undefined
  return { layout, settings, legendFont, visual, formalBounds, knownBounds, ...(desk ? { desk } : {}), hasLegendText, hasGroupText,
    titleText, authorText, hasMetadataText,
    metadataColor: desk?.nameColor ?? metadataTextColor(settings, matColor),
    hasText: hasLegendText || hasGroupText || hasMetadataText, issues }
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

/** Edges in whole grid steps, moved apart to the smallest exact ratio that holds them; what is added is the same on both sides. */
function fitGridToAspectRatio(grid: Bounds, aspectRatio: ImageAspectRatio): Bounds {
  if (aspectRatio === 'auto') return grid
  const ratio = ASPECT_RATIO_PARTS[aspectRatio]
  const parts = Math.max(Math.ceil((grid.maxX - grid.minX) / ratio.width), Math.ceil((grid.maxY - grid.minY) / ratio.height))
  const minX = grid.minX - Math.floor((parts * ratio.width - (grid.maxX - grid.minX)) / 2)
  const minY = grid.minY - Math.floor((parts * ratio.height - (grid.maxY - grid.minY)) / 2)
  return { minX, minY, maxX: minX + parts * ratio.width, maxY: minY + parts * ratio.height }
}

interface BlockSize { readonly width: number; readonly height: number }

/**
 * With an aspect ratio the layout name is in the top left corner of the image and the author in the bottom right
 * one, `padding` away from its edges. Gives what the image has to hold, without the padding, so that neither
 * touches the artwork nor the other: the artwork itself when the ratio leaves them enough room, else a larger
 * area around the same centre.
 */
export function contentBoundsForCorners(artwork: Bounds, padding: number, aspectRatio: Exclude<ImageAspectRatio, 'auto'>,
  title?: BlockSize, author?: BlockSize): Bounds {
  const ratio = ASPECT_RATIO_PARTS[aspectRatio].width / ASPECT_RATIO_PARTS[aspectRatio].height
  const gap = IMAGE_METADATA_TOKENS.artworkGap
  const width = artwork.maxX - artwork.minX, height = artwork.maxY - artwork.minY
  // Everything is a lower limit for the height of the image; its width follows from the ratio.
  let imageHeight = Math.max(height + 2 * padding, (width + 2 * padding) / ratio)
  for (const block of [title, author]) if (block) {
    const above = height + 2 * (padding + block.height + gap)
    const beside = (width + 2 * (padding + block.width + gap)) / ratio
    imageHeight = Math.max(imageHeight, block.height + 2 * padding, (block.width + 2 * padding) / ratio, Math.min(above, beside))
  }
  if (title && author) imageHeight = Math.max(imageHeight, Math.min(title.height + author.height + gap + 2 * padding,
    (title.width + author.width + gap + 2 * padding) / ratio))
  const growX = Math.max(0, (imageHeight * ratio - 2 * padding - width) / 2)
  const growY = Math.max(0, (imageHeight - 2 * padding - height) / 2)
  return { minX: artwork.minX - growX, minY: artwork.minY - growY, maxX: artwork.maxX + growX, maxY: artwork.maxY + growY }
}

/** `pixelsPerU` is only the size the image is given; the edges do not depend on it. */
export function finalizeImageBounds(artworkBounds: Bounds, padding: number,
  pixelsPerU = SVG_PIXELS_PER_U, aspectRatio: ImageAspectRatio = 'auto'): ImageOutputBounds | undefined {
  const values = [artworkBounds.minX, artworkBounds.minY, artworkBounds.maxX, artworkBounds.maxY, padding]
  if (values.some(value => !Number.isFinite(value)) || padding < 0
    || artworkBounds.maxX <= artworkBounds.minX || artworkBounds.maxY <= artworkBounds.minY) return undefined
  const grid = fitGridToAspectRatio({ minX: gridFloor(artworkBounds.minX - padding), minY: gridFloor(artworkBounds.minY - padding),
    maxX: gridCeil(artworkBounds.maxX + padding), maxY: gridCeil(artworkBounds.maxY + padding) }, aspectRatio)
  const viewBox = { minX: grid.minX / IMAGE_EDGE_GRID_PER_U, minY: grid.minY / IMAGE_EDGE_GRID_PER_U,
    maxX: grid.maxX / IMAGE_EDGE_GRID_PER_U, maxY: grid.maxY / IMAGE_EDGE_GRID_PER_U }
  // Integer grid steps times px/u, divided once: an exact size such as 4 u gives exactly 512.
  const width = (grid.maxX - grid.minX) * pixelsPerU / IMAGE_EDGE_GRID_PER_U
  const height = (grid.maxY - grid.minY) * pixelsPerU / IMAGE_EDGE_GRID_PER_U
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return undefined
  return { artwork: artworkBounds, viewBox, width, height }
}

/**
 * Pixel dimensions expand only the right/bottom edge; geometry and the common px/u scale stay unchanged.
 * With an aspect ratio they are the next larger whole pixels of exactly that ratio, up to 16 px more, so the image
 * grows on both sides; the left and top edges stay on the grid.
 */
export function computePngRasterBounds(artworkBounds: Bounds, padding: number,
  dpi: PngDpi, aspectRatio: ImageAspectRatio = 'auto'): ImageOutputBounds | undefined {
  if (!PNG_DPIS.includes(dpi)) return undefined
  const pixelsPerU = pngPixelsPerU(dpi)
  const base = finalizeImageBounds(artworkBounds, padding, SVG_PIXELS_PER_U, aspectRatio)
  if (!base) return undefined
  const step = aspectRatio === 'auto' ? { width: 1, height: 1 } : ASPECT_RATIO_PARTS[aspectRatio]
  const width = Math.ceil(gridSpan(base.viewBox.minX, base.viewBox.maxX) / step.width * pixelsPerU / IMAGE_EDGE_GRID_PER_U) * step.width
  const height = Math.ceil(gridSpan(base.viewBox.minY, base.viewBox.maxY) / step.height * pixelsPerU / IMAGE_EDGE_GRID_PER_U) * step.height
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0) return undefined
  // Half of what the whole pixels add goes to the left and the top, rounded towards the artwork so that the other half still covers it.
  const start = (min: number, max: number, pixels: number) => aspectRatio === 'auto' ? min
    : gridCeil(min - (pixels / pixelsPerU - (max - min)) / 2) / IMAGE_EDGE_GRID_PER_U
  const minX = start(base.viewBox.minX, base.viewBox.maxX, width), minY = start(base.viewBox.minY, base.viewBox.maxY, height)
  const viewBox = { minX, minY, maxX: minX + width / pixelsPerU, maxY: minY + height / pixelsPerU }
  if (![viewBox.maxX, viewBox.maxY].every(Number.isFinite)) return undefined
  return { artwork: artworkBounds, viewBox, width, height }
}

/**
 * A PNG with a desk is as wide as chosen, and its height is the whole number the aspect ratio gives. What is drawn is
 * the same as in the SVG; only the scale differs.
 */
export function computeDeskPngBounds(image: Bounds, width: DeskPngWidth, aspectRatio: ImageDeskSettings['aspectRatio']): ImageOutputBounds | undefined {
  const base = DESK_PNG_WIDTHS.includes(width) ? finalizeImageBounds(image, 0, SVG_PIXELS_PER_U, aspectRatio) : undefined
  const parts = ASPECT_RATIO_PARTS[aspectRatio]
  return base && { ...base, width, height: width / parts.width * parts.height }
}

/** How a PNG is sized: by its resolution, or with a desk by its width. */
export type PngSize = PngDpi | { readonly width: DeskPngWidth }

/** The size of the PNG as far as it is known before anything is measured; with a desk it is final. */
export function preliminaryPngBounds({ desk, settings, knownBounds }: PreparedImageExport, size: PngSize): ImageOutputBounds | undefined {
  if (typeof size === 'number') return desk ? undefined : computePngRasterBounds(knownBounds, settings.padding, size, settings.aspectRatio)
  return desk && settings.desk && computeDeskPngBounds(desk.image, size.width, settings.desk.aspectRatio)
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
