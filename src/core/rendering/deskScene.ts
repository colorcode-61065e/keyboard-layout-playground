import { boundsVertices } from '../geometry/rect'
import type { Bounds } from '../geometry/rect'
import { keyWorldVertices } from '../geometry/selection'
import { localToWorld } from '../geometry/transform'
import type { Point } from '../model/geometry'

import type { KeyboardLayout } from '../model/layout'
import { mmToU } from '../units/measurement'
import { colorThatStandsOut, mostCommonKeyColor } from './caseColor'
import { contrastRatio, mixColor } from './color'
import { IMAGE_METADATA_TOKENS } from './imageExport'
import type { DeskColor, ImageDeskSettings } from './imageExport'
import type { CaseVisual, KeySilhouette, KeyVisualModel, PartVisualModel, StandardTopVisual } from './types'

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

/** For the wood, the average colour of its picture: it is below the picture, and gives the shadows on it their colour. */
export const DESK_COLORS_HEX: Record<DeskColor, string> = { 'light-wood': '#D3AA7D', 'dark-wood': '#5E3C2B', white: '#F1F0EC', black: '#3A3B40' }
export const DESK_NAME_COLORS: Record<DeskColor, string> = { 'light-wood': '#33200F', 'dark-wood': '#FFFFFF', white: '#333333', black: '#F2F2F2' }

/** How strongly the pictures show. */
export const DESK_SURFACE = Object.freeze({
  leather: .22,
  /** The daylight from the upper left, over the whole image. White light shows more on a dark desk. */
  daylight: { 'light-wood': .18, 'dark-wood': .14, white: .18, black: .14 },
  grain: { keys: .06, case: .1, mouse: .08 },
}) satisfies { readonly daylight: Record<DeskColor, number>; readonly [part: string]: unknown }
/** How much lighter or darker a key can be than the others, and how much from its upper left to its lower right. */
export const DESK_KEY_TONE = Object.freeze({ vary: .02, slope: .03 })

/** Fades without an edge: how much is left at each part of the way. */
export const SOFT_FADE = [[0, 1], [.2, .9], [.4, .65], [.6, .35], [.8, .1], [1, 0]] as const

/** In u. `blur` is the standard deviation. */
export interface ShadowSpec { readonly offset: Point; readonly blur: number; readonly opacity: number }
/**
 * Two blurred shadows for each thing: a wide one that it throws, and a narrow one where it touches. They go to the lower
 * right, as the light comes from the upper left, like on the keys. The higher a thing is, the longer its shadow.
 */
export const DESK_SHADOWS = Object.freeze({
  mat: [{ offset: { x: .1, y: .13 }, blur: .14, opacity: .34 }, { offset: { x: .025, y: .035 }, blur: .035, opacity: .4 }],
  keyboard: [{ offset: { x: .44, y: .56 }, blur: .36, opacity: .38 }, { offset: { x: .07, y: .09 }, blur: .08, opacity: .42 }],
  /** Keys without a case lie flat on the mat. */
  keys: [{ offset: { x: .17, y: .22 }, blur: .15, opacity: .36 }, { offset: { x: .045, y: .06 }, blur: .045, opacity: .36 }],
  mouse: [{ offset: { x: .54, y: .68 }, blur: .46, opacity: .4 }, { offset: { x: .08, y: .1 }, blur: .09, opacity: .42 }],
  /** Of all the keys together, in their case. */
  keysInCase: [{ offset: { x: .07, y: .09 }, blur: .06, opacity: .4 }, { offset: { x: .015, y: .02 }, blur: .02, opacity: .24 }],
  /** Of the knobs, which stand higher than the keys around them. */
  parts: [{ offset: { x: .15, y: .19 }, blur: .11, opacity: .4 }, { offset: { x: .035, y: .045 }, blur: .035, opacity: .34 }],
  /** Of the bases of trackballs and of the boards: thin plates below the keys. */
  plates: [{ offset: { x: .07, y: .09 }, blur: .06, opacity: .22 }, { offset: { x: .025, y: .03 }, blur: .022, opacity: .24 }],
}) satisfies Record<string, readonly ShadowSpec[]>
/** A shadow keeps a little of the colour of what it falls on. */
export const shadowColorOn = (color: string) => mixColor(color, '#000000', .84)
/** How far a shadow reaches past its shape: beyond three times the blur nothing of it is left. */
export const shadowReach = ({ offset, blur }: ShadowSpec) => 3 * blur + Math.max(offset.x, offset.y)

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
  /** What casts the shadows, as path data: the cases, and the keys without one. */
  readonly caseShape: string
  readonly keyShape: string
  /** Every key, for the shadow in the case; and those that are not jewels, for the grain. */
  readonly allKeyShape: string
  readonly plainKeyShape: string
  /** The circles of the knobs and balls in a case, and of those that lie on the mat without one. */
  readonly partShape: string
  readonly loosePartShape: string
  /** The same of the plates below the keys. */
  readonly plateShape: string
  readonly loosePlateShape: string
  readonly keyTops: readonly KeyTop[]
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

/** A little lighter than the mat; darker on one that is nearly white. On a dark one the leather hides a thread that is not much lighter. */
function stitchColor(matColor: string): string {
  const pick = (paint: string, amounts: readonly number[], least: number) => amounts.map(amount => mixColor(matColor, paint, amount)).find(color => contrastRatio(color, matColor) >= least)
  const dark = contrastRatio(matColor, '#000000') <= 4.6
  return (dark ? pick('#FFFFFF', [.3, .4, .5, .6, .7], 3) : undefined) ?? pick('#FFFFFF', [.22, .3, .4, .5, .6], 1.45) ?? pick('#000000', [.2, .26, .32], 1.45) ?? mixColor(matColor, '#000000', .32)
}

/** White light shows more on a dark mat: how much of it is left there. */
export function matDaylightShare(matColor: string): number {
  const luminance = contrastRatio(matColor, '#000000') * .05 - .05
  return luminance >= .5 ? 1 : round(.4 + .6 * Math.sqrt(luminance / .5), 2)
}

export interface KeyTop {
  /** The top of the key where it really is, as path data. */
  readonly d: string
  /** -1 to 1 in steps of a quarter: how much lighter or darker than the others. It follows from the place of the key, so it is always the same. */
  readonly level: number
}

function keyTop({ position, rotation, body }: KeyVisualModel): KeyTop {
  const turn = rotation * Math.PI / 180, cos = Math.cos(turn), sin = Math.sin(turn)
  const at = (x: number, y: number) => `${round(position.x + x * cos - y * sin)} ${round(position.y + x * sin + y * cos)}`
  const silhouette = (shape: KeySilhouette) => shape.roundedContours.map(corners => corners.map(({ entry, corner, exit }, index) =>
    `${index ? 'L' : 'M'}${at(entry.x, entry.y)}Q${at(corner.x, corner.y)} ${at(exit.x, exit.y)}`).join('') + 'Z').join('')
  const outline = (top: StandardTopVisual) => {
    if (top.kind === 'silhouette') return silhouette(top.silhouette)
    const { radius } = top, arc = (x: number, y: number) => `A${round(radius)} ${round(radius)} 0 0 1 ${at(x, y)}`
    if (top.kind === 'circle') { const { x, y } = top.center; return `M${at(x - radius, y)}${arc(x + radius, y)}${arc(x - radius, y)}Z` }
    const { minX, minY, maxX, maxY } = top.bounds
    return `M${at(minX + radius, minY)}L${at(maxX - radius, minY)}${arc(maxX, minY + radius)}L${at(maxX, maxY - radius)}${arc(maxX - radius, maxY)}`
      + `L${at(minX + radius, maxY)}${arc(minX, maxY - radius)}L${at(minX, minY + radius)}${arc(minX + radius, minY)}Z`
  }
  return { d: body.kind === 'jewel' ? silhouette(body.top) : outline(body.relief?.kind === 'raised' ? body.relief.faceShape : body.top),
    level: Math.round((hash(Math.round(position.x * 100), Math.round(position.y * 100)) * 2 - 1) * 4) / 4 }
}

/** The outlines of the keys as they lie, as path data. */
const outlines = (keys: KeyboardLayout['keys']) => keys.flatMap(key => {
  const points = keyWorldVertices(key).map(p => `${round(p.x)} ${round(p.y)}`)
  return Array.from({ length: points.length / 4 }, (_, index) => `M${points.slice(index * 4, index * 4 + 4).join('L')}Z`)
}).join('')

/** The circles of the parts that stand on the keyboard, as path data. */
const circles = (parts: readonly PartVisualModel[]) => parts.flatMap(part => {
  if (part.shape !== 'round') return []
  const radius = round(part.radius), { x, y } = part.center
  const arc = (to: number) => `A${radius} ${radius} 0 0 1 ${round(to)} ${round(y)}`
  return [`M${round(x - radius)} ${round(y)}${arc(x + radius)}${arc(x - radius)}Z`]
}).join('')
const plates = (parts: readonly PartVisualModel[]) => parts.flatMap(part => part.shape !== 'plate' ? [] : [
  `M${boundsVertices({ minX: 0, minY: 0, maxX: part.width, maxY: part.height }).map(point => localToWorld(point, part.position, part.rotation))
    .map(p => `${round(p.x)} ${round(p.y)}`).join('L')}Z`]).join('')

export function computeDeskScene({ layout, parts, settings, keys, cases, looseIds, keyboard, matColor, titleLines, authorLines }: {
  layout: KeyboardLayout
  /** Those that are drawn. */
  parts: readonly PartVisualModel[]
  settings: ImageDeskSettings
  keys: readonly KeyVisualModel[]
  cases: readonly CaseVisual[]
  /** Keys and parts that lie on the mat without a case. */
  looseIds: ReadonlySet<string>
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
    keyShape: outlines(layout.keys.filter(key => looseIds.has(key.id))), allKeyShape: outlines(layout.keys),
    partShape: circles(parts.filter(part => !looseIds.has(part.id))), loosePartShape: circles(parts.filter(part => looseIds.has(part.id))),
    plateShape: plates(parts.filter(part => !looseIds.has(part.id))), loosePlateShape: plates(parts.filter(part => looseIds.has(part.id))),
    plainKeyShape: outlines(layout.keys.filter(key => key.keycapStyle.profile !== 'JEWEL')), keyTops: keys.map(keyTop),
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

/** 0 to 1, always the same for the same place. */
function hash(x: number, y: number): number {
  let h = 0x9E3779B9
  for (const value of [x, y, 77]) { h = Math.imul(h ^ value, 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16 }
  return (h >>> 0) / 0x100000000
}
