import type { Bounds } from '../geometry/rect'
import { keyWorldVertices } from '../geometry/selection'
import type { Point } from '../model/geometry'
import type { KeyboardLayout } from '../model/layout'
import { mmToU } from '../units/measurement'
import { colorThatStandsOut, mostCommonKeyColor } from './caseColor'
import { contrastRatio, mixColor } from './color'
import { IMAGE_METADATA_TOKENS } from './imageExport'
import type { DeskColor, ImageDeskSettings } from './imageExport'
import type { CaseVisual, KeyVisualModel } from './types'

/** In u, unless it says otherwise. */
export const DESK_TOKENS = Object.freeze({
  /** The least of the desk to be seen on every side of the mat, and of a keyboard that reaches past it. */
  margin: 2,
  matRadius: mmToU(12),
  matEdge: .035,
  /** From the edge of the mat to the middle of the seam around it. */
  stitchInset: mmToU(4),
  stitchLength: mmToU(3),
  stitchGap: mmToU(1.5),
  stitchWidth: mmToU(.6),
  mouseWidth: mmToU(60),
  mouseLength: mmToU(110),
  /** Between the keyboard and the mouse; less, down to `mouseGapLeast`, where the mat would not be seen for `matSide` beside them. */
  mouseGap: 3,
  mouseGapLeast: 1.5,
  matSide: 1,
  /** The layout name lies above the mat and the author below it. */
  titleFontSize: .9,
  authorFontSize: .5,
  /** From the mat to a name, whatever the shape of the image. */
  nameGap: .6,
  /** At least this far from a name to the edge of the image. */
  nameRoom: .5,
})

export const DESK_COLORS_HEX: Record<DeskColor, string> = { wood: '#D3B188', white: '#F1F0EC', black: '#3A3B40' }
export const DESK_NAME_COLORS: Record<DeskColor, string> = { wood: '#33200F', white: '#333333', black: '#F2F2F2' }

/**
 * How strongly the daylight from a window at the upper left shows: white there, black at the lower right. On the mat it
 * is weak, so that it keeps the colour of the layout's background.
 */
export const DESK_LIGHT = Object.freeze({
  wood: { light: .2, shade: .2 }, white: { light: .5, shade: .13 }, black: { light: .2, shade: .28 }, mat: { light: .07, shade: .06 },
}) satisfies Record<DeskColor | 'mat', { readonly light: number; readonly shade: number }>
/** Fades without an edge: how much is left at each part of the way. */
export const SOFT_FADE = [[0, 1], [.2, .9], [.4, .65], [.6, .35], [.8, .1], [1, 0]] as const

/**
 * Darkest at the shape and gone `spread` away from where `offset` moves it to: to the lower right, as the light comes
 * from the upper left, like on the keys. The higher a thing is, the longer its shadow.
 */
export interface ShadowSpec { readonly offset: Point; readonly spread: number; readonly opacity: number }
export const DESK_SHADOWS = Object.freeze({
  mat: { offset: { x: .16, y: .2 }, spread: .3, opacity: .34 },
  keyboard: { offset: { x: .62, y: .78 }, spread: .82, opacity: .34 },
  /** Keys without a case lie flat: a short shadow for each. */
  keys: { offset: { x: .26, y: .33 }, spread: .4, opacity: .34 },
  mouse: { offset: { x: .78, y: .98 }, spread: 1, opacity: .34 },
  /** Of the names, as if they floated a little above the desk. */
  name: { offset: { x: .07, y: .09 }, spread: .1, opacity: .3 },
}) satisfies Record<string, ShadowSpec>

/**
 * A soft edge without a filter: the same shape drawn several times, each a little smaller and less far away, and all of
 * them faint. `growth` is how far a layer reaches past the shape. Largest first.
 */
export function shadowLayers({ offset, spread, opacity }: ShadowSpec): { readonly offset: Point; readonly growth: number; readonly opacity: number }[] {
  // Close enough together that no step shows, however long the shadow is.
  const layers = Math.min(32, Math.max(8, Math.ceil(spread * 32)))
  // What all layers down to this one add up to: faint for most of the way, dark at the foot.
  const total = (index: number) => opacity * ((index + 1) / layers) ** 2.2
  return Array.from({ length: layers }, (_, index) => {
    const share = 1 - (index + .5) / layers
    return { offset: { x: round(offset.x * share), y: round(offset.y * share) }, growth: round(spread * share),
      opacity: round(1 - (1 - total(index)) / (1 - (index ? total(index - 1) : 0)), 4) }
  })
}

const round = (value: number, digits = 3) => Math.round(value * 10 ** digits) / 10 ** digits

export interface DeskScene {
  readonly color: DeskColor
  /** The middle of the mat and of the image. */
  readonly center: Point
  readonly mat: Bounds
  readonly matColor: string
  /** A thin edge that shows where the mat ends on a desk of the same colour. */
  readonly matEdgeColor: string
  readonly stitchColor: string
  readonly nameColor: string
  readonly titleFontSize: number
  readonly authorFontSize: number
  /** The case, or the keys where there is none; the halves of a split keyboard together. */
  readonly keyboard: Bounds
  readonly mouse?: { readonly bounds: Bounds; readonly color: string }
  /** What casts the shadow of the keyboard, as path data. */
  readonly caseShape: string
  readonly keyShape: string
  /** What the image has to hold. It follows from the mat, the keyboard and the number of lines of the names, not from measured text. */
  readonly image: Bounds
  /** The mat and all that lies on it. The names keep off it. */
  readonly things: Bounds
  /** The keyboard or the mouse reaches past the mat. */
  readonly overflows: boolean
}

const around = (center: Point, width: number, height: number): Bounds => ({ minX: center.x - width / 2, minY: center.y - height / 2,
  maxX: center.x + width / 2, maxY: center.y + height / 2 })

export function deskMatSize(settings: Pick<ImageDeskSettings, 'mat'>): { readonly width: number; readonly height: number } {
  const [width, height] = settings.mat.split('x').map(Number)
  return { width: mmToU(width), height: mmToU(height) }
}

const nameHeight = (lines: number, fontSize: number) => {
  const { ascent, descent, lineHeight } = IMAGE_METADATA_TOKENS
  return lines ? (ascent + (lines - 1) * lineHeight + descent) * fontSize : 0
}

/** A little lighter than the mat; darker on one that is nearly white. */
function stitchColor(matColor: string): string {
  const lighter = [.22, .3, .4, .5, .6].map(amount => mixColor(matColor, '#FFFFFF', amount)), darker = [.2, .26, .32].map(amount => mixColor(matColor, '#000000', amount))
  return [...lighter, ...darker].find(color => contrastRatio(color, matColor) >= 1.45) ?? darker[2]
}

export function computeDeskScene({ layout, settings, keys, cases, looseKeyIds, keyboard, matColor, titleLines, authorLines }: {
  layout: KeyboardLayout
  settings: ImageDeskSettings
  keys: readonly KeyVisualModel[]
  cases: readonly CaseVisual[]
  /** Keys that lie on the mat without a case. */
  looseKeyIds: ReadonlySet<string>
  keyboard: Bounds
  matColor: string
  /** How many lines the names have; 0 where they are not shown. */
  titleLines: number
  authorLines: number
}): DeskScene {
  const { margin, mouseWidth, mouseLength, mouseGap, mouseGapLeast, matSide, nameGap, nameRoom, titleFontSize, authorFontSize } = DESK_TOKENS
  const size = deskMatSize(settings), middleY = (keyboard.minY + keyboard.maxY) / 2
  const gap = Math.min(mouseGap, Math.max(mouseGapLeast, size.width - 2 * matSide - mouseWidth - (keyboard.maxX - keyboard.minX)))
  const mouse = settings.mouse ? around({ x: keyboard.maxX + gap + mouseWidth / 2, y: middleY }, mouseWidth, mouseLength) : undefined
  // The keyboard, the gap and the mouse are centred together.
  const center = { x: (keyboard.minX + (mouse ?? keyboard).maxX) / 2, y: middleY }
  const mat = around(center, size.width, size.height)
  const things = mouse ? [keyboard, mouse] : [keyboard]
  const overflows = things.some(item => item.minX < mat.minX - 1e-6 || item.minY < mat.minY - 1e-6 || item.maxX > mat.maxX + 1e-6 || item.maxY > mat.maxY + 1e-6)
  const all = [mat, ...things].reduce((bounds, item) => ({ minX: Math.min(bounds.minX, item.minX), minY: Math.min(bounds.minY, item.minY),
    maxX: Math.max(bounds.maxX, item.maxX), maxY: Math.max(bounds.maxY, item.maxY) }))
  // As far on both sides, so that the mat stays in the middle.
  const names = Math.max(nameHeight(titleLines, titleFontSize), nameHeight(authorLines, authorFontSize))
  const reachX = Math.max(center.x - all.minX, all.maxX - center.x) + margin
  const reachY = Math.max(center.y - all.minY, all.maxY - center.y) + Math.max(margin, names ? nameGap + names + nameRoom : 0)
  const desk = DESK_COLORS_HEX[settings.color]
  const keyColor = mostCommonKeyColor(keys)
  const shades = (color: string) => [.18, .24, .3, .36].flatMap(amount => [mixColor(color, '#000000', amount), mixColor(color, '#FFFFFF', amount)])
  const edges = [.16, .28, .4].flatMap(amount => [mixColor(matColor, '#000000', amount), mixColor(matColor, '#FFFFFF', amount)])
  return { color: settings.color, center, mat, matColor, keyboard, overflows, things: all, stitchColor: stitchColor(matColor), nameColor: DESK_NAME_COLORS[settings.color], titleFontSize, authorFontSize,
    matEdgeColor: contrastRatio(matColor, desk) >= 1.3 ? edges[0] : edges.find(color => contrastRatio(color, desk) >= 1.3 && contrastRatio(color, matColor) >= 1.2)
      ?? edges.reduce((best, color) => contrastRatio(color, desk) > contrastRatio(best, desk) ? color : best),
    ...(mouse ? { mouse: { bounds: mouse, color: colorThatStandsOut([keyColor, ...shades(keyColor)], matColor) } } : {}),
    caseShape: cases.map(item => item.body.outer).join(' '),
    keyShape: layout.keys.filter(key => looseKeyIds.has(key.id)).flatMap(key => {
      const points = keyWorldVertices(key).map(p => `${round(p.x)} ${round(p.y)}`)
      return Array.from({ length: points.length / 4 }, (_, index) => `M ${points.slice(index * 4, index * 4 + 4).join(' L ')} Z`)
    }).join(' '),
    image: around(center, 2 * reachX, 2 * reachY) }
}

/**
 * Where the layout name ('title') or the author goes: on the desk close to the mat, the name above from the left end of
 * the mat, the author below to its right end. One longer than the mat is drawn smaller by `scale`.
 */
export function placeDeskName(role: 'title' | 'author', size: { readonly width: number; readonly height: number },
  { mat, things }: Pick<DeskScene, 'mat' | 'things'>): { readonly bounds: Bounds; readonly scale: number } {
  const scale = Math.min(1, (mat.maxX - mat.minX) / size.width)
  const width = size.width * scale, height = size.height * scale
  const minX = role === 'title' ? mat.minX : mat.maxX - width
  const minY = role === 'title' ? things.minY - DESK_TOKENS.nameGap - height : things.maxY + DESK_TOKENS.nameGap
  return { bounds: { minX, minY, maxX: minX + width, maxY: minY + height }, scale }
}

/**
 * The seam around the mat: a path that starts on a straight side, and a dash pattern that fits into it a whole number
 * of times, so that no stitch is cut where it closes. A dash is shorter than its stitch by the round ends.
 */
export function matStitching(mat: Bounds): { readonly d: string; readonly length: number; readonly dash: number; readonly gap: number; readonly count: number } {
  const { stitchInset: inset, matRadius, stitchLength, stitchGap, stitchWidth } = DESK_TOKENS
  const r = matRadius - inset, left = mat.minX + inset, top = mat.minY + inset, right = mat.maxX - inset, bottom = mat.maxY - inset
  const length = 2 * (right - left + bottom - top) - 8 * r + 2 * Math.PI * r
  const count = Math.round(length / (stitchLength + stitchGap)), period = length / count
  const dash = period * stitchLength / (stitchLength + stitchGap) - stitchWidth
  const n = (value: number) => round(value, 5), arc = (x: number, y: number) => `A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y)}`
  return { length, count, dash: round(dash, 7), gap: round(period - dash, 7),
    d: `M${n(left + r)} ${n(top)}H${n(right - r)}${arc(right, top + r)}V${n(bottom - r)}${arc(right - r, bottom)}H${n(left + r)}${arc(left, bottom - r)}V${n(top + r)}${arc(left + r, top)}Z` }
}

/** 0 to 1, always the same for the same numbers. */
function hash(...values: number[]): number {
  let h = 0x9E3779B9
  for (const value of values) { h = Math.imul(h ^ value, 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16 }
  return (h >>> 0) / 0x100000000
}
/** Smooth between whole numbers of x; -1 to 1. */
function wave(x: number, seed: number): number {
  const from = Math.floor(x), t = x - from, ease = t * t * (3 - 2 * t)
  return (hash(from, seed) * (1 - ease) + hash(from + 1, seed) * ease) * 2 - 1
}

/** Smooth over the plane between whole numbers; -1 to 1. */
function drift(x: number, y: number, seed: number): number {
  const from = Math.floor(y), t = y - from, ease = t * t * (3 - 2 * t)
  return wave(x, seed + from * 7919) * (1 - ease) + wave(x, seed + (from + 1) * 7919) * ease
}

export interface WoodGrain {
  /** Lines of one width and colour share a path. */
  readonly lines: readonly { readonly d: string; readonly width: number; readonly color: string; readonly opacity: number }[]
}
const ROW = .17
const STEP = 6
/** The broad ones make the wood lighter and darker here and there: three lines on top of each other, for a soft edge. */
const GRAIN_STYLES = [
  { widths: [.02], color: '#7A5230', opacity: .22 }, { widths: [.032], color: '#8A6038', opacity: .2 }, { widths: [.05], color: '#8F6840', opacity: .14 },
  { widths: [.03], color: '#F3DFC0', opacity: .26 }, { widths: [.24, .13], color: '#94703F', opacity: .05, whole: true },
  { widths: [1.5, 1.05, .6], color: '#7A5230', opacity: .022, whole: true }, { widths: [1.7, 1.2, .7], color: '#F6E4C6', opacity: .04, whole: true },
] as const
/** Of every hundred rows, how many are up to this style; the rest stay empty. */
const GRAIN_SHARES = [22, 42, 54, 66, 78, 85, 92]

/**
 * One piece of wood with the grain across, from edge to edge. Every line is worked out from its place relative to
 * `center`, so the same spot looks the same however large the image is. Ends beyond the area are not cut.
 */
export function computeWoodGrain(area: Bounds, center: Point): WoodGrain {
  const paths = GRAIN_STYLES.map(() => '')
  const firstCell = Math.floor((area.minX - center.x) / STEP), lastCell = Math.ceil((area.maxX - center.x) / STEP) + 1
  // Lines beyond the area can bend into it.
  const firstRow = Math.floor((area.minY - center.y - 2.5) / ROW), lastRow = Math.ceil((area.maxY - center.y + 2.5) / ROW)
  for (let row = firstRow; row <= lastRow; row++) {
    // Closer together in some places than in others, and never in even steps.
    const base = row * ROW + wave(row / 9, 11) * .5 + (hash(row, 3) - .5) * ROW * .9
    const pick = hash(row, 4) * 100, style = GRAIN_SHARES.findIndex(share => pick < share)
    if (style < 0) continue
    // Each line has its own places to end, not all of them in one column.
    const left = center.x + (hash(row, 5) - 1) * STEP
    const at = (whole: number) => {
      const x = whole * STEP + left - center.x
      // Neighbours bend together.
      return base + drift(x / 17, base / 6.5, 21) * .95 + drift(x / 8, base / 3.2, 22) * .2
    }
    const slope = (cell: number) => (at(cell + 1) - at(cell - 1)) / 2
    let open = false
    for (let cell = firstCell; cell < lastCell; cell++) {
      if (!('whole' in GRAIN_STYLES[style]) && wave(cell / 3.1, row * 17 + 9) < -.35) { open = false; continue }
      const y = (value: number) => round(center.y + value, 2)
      if (!open) {
        paths[style] += `M${round(left + cell * STEP, 2)} ${y(at(cell))}C${round(left + (cell + 1 / 3) * STEP, 2)} ${y(at(cell) + slope(cell) / 3)} `
        open = true
      } else paths[style] += 'S'
      paths[style] += `${round(left + (cell + 2 / 3) * STEP, 2)} ${y(at(cell + 1) - slope(cell + 1) / 3)} ${round(left + (cell + 1) * STEP, 2)} ${y(at(cell + 1))}`
    }
  }
  // The broad ones first, below the fine lines.
  return { lines: GRAIN_STYLES.flatMap(({ widths, color, opacity }, index) => paths[index] ? widths.map(width => ({ width, color, opacity, d: paths[index] })) : [])
    .sort((a, b) => b.width - a.width) }
}
