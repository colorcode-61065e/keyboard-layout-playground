import type { Bounds } from '../geometry/rect'
import { keyWorldVertices } from '../geometry/selection'
import type { Point } from '../model/geometry'
import type { KeyboardLayout } from '../model/layout'
import { mmToU } from '../units/measurement'
import { colorThatStandsOut, mostCommonKeyColor } from './caseColor'
import { contrastRatio, mixColor } from './color'
import type { DeskColor, ImageDeskSettings } from './imageExport'
import type { CaseVisual, KeyVisualModel } from './types'

/** In u, unless it says otherwise. */
export const DESK_TOKENS = Object.freeze({
  /** The least of the desk to be seen on every side of the mat, and of a keyboard that reaches past it. */
  margin: 2,
  matRadius: mmToU(8),
  matEdge: .035,
  mouseWidth: mmToU(60),
  mouseLength: mmToU(110),
  /** Between the keyboard and the mouse. */
  mouseGap: 3,
  /** From the edges of the mat to the layout name and the author; less, down to `nameEdge`, where they would touch something. */
  nameInset: 1,
  nameEdge: .25,
  nameGap: .25,
})

export const DESK_COLORS_HEX: Record<DeskColor, string> = { wood: '#D3B188', white: '#F1F0EC', black: '#1F1F22' }

/**
 * Darkest at the shape and gone `spread` away from where `offset` moves it to: to the lower right, as the light comes
 * from the upper left, like on the keys.
 */
export interface ShadowSpec { readonly offset: Point; readonly spread: number; readonly opacity: number }
export const DESK_SHADOWS = Object.freeze({
  mat: { offset: { x: .1, y: .14 }, spread: .28, opacity: .26 },
  keyboard: { offset: { x: .4, y: .55 }, spread: .72, opacity: .32 },
  /** Keys without a case lie flat: a short shadow for each. */
  keys: { offset: { x: .14, y: .2 }, spread: .28, opacity: .32 },
  mouse: { offset: { x: .36, y: .5 }, spread: .66, opacity: .32 },
}) satisfies Record<string, ShadowSpec>
const SHADOW_LAYERS = 20

/**
 * A soft edge without a filter: the same shape drawn several times, each a little smaller and less far away, and all of
 * them faint. `growth` is how far a layer reaches past the shape. Largest first.
 */
export function shadowLayers({ offset, spread, opacity }: ShadowSpec): { readonly offset: Point; readonly growth: number; readonly opacity: number }[] {
  // What all layers down to this one add up to.
  const total = (index: number) => opacity * ((index + 1) / SHADOW_LAYERS) ** 2
  return Array.from({ length: SHADOW_LAYERS }, (_, index) => {
    const share = 1 - (index + .5) / SHADOW_LAYERS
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
  /** The case, or the keys where there is none; the halves of a split keyboard together. */
  readonly keyboard: Bounds
  readonly mouse?: { readonly bounds: Bounds; readonly color: string }
  /** What casts the shadow of the keyboard, as path data. */
  readonly caseShape: string
  readonly keyShape: string
  /** What the image has to hold. It follows from the mat and the keyboard alone, not from measured text. */
  readonly image: Bounds
  /** The keyboard or the mouse reaches past the mat. */
  readonly overflows: boolean
}

const around = (center: Point, width: number, height: number): Bounds => ({ minX: center.x - width / 2, minY: center.y - height / 2,
  maxX: center.x + width / 2, maxY: center.y + height / 2 })

export function deskMatSize(settings: Pick<ImageDeskSettings, 'mat'>): { readonly width: number; readonly height: number } {
  const [width, height] = settings.mat.split('x').map(Number)
  return { width: mmToU(width), height: mmToU(height) }
}

export function computeDeskScene({ layout, settings, keys, cases, looseKeyIds, keyboard, matColor }: {
  layout: KeyboardLayout
  settings: ImageDeskSettings
  keys: readonly KeyVisualModel[]
  cases: readonly CaseVisual[]
  /** Keys that lie on the mat without a case. */
  looseKeyIds: ReadonlySet<string>
  keyboard: Bounds
  matColor: string
}): DeskScene {
  const { margin, mouseWidth, mouseLength, mouseGap } = DESK_TOKENS
  const middleY = (keyboard.minY + keyboard.maxY) / 2
  const mouse = settings.mouse ? around({ x: keyboard.maxX + mouseGap + mouseWidth / 2, y: middleY }, mouseWidth, mouseLength) : undefined
  // The keyboard, the gap and the mouse are centred together.
  const center = { x: (keyboard.minX + (mouse ?? keyboard).maxX) / 2, y: middleY }
  const size = deskMatSize(settings), mat = around(center, size.width, size.height)
  const things = mouse ? [keyboard, mouse] : [keyboard]
  const overflows = things.some(item => item.minX < mat.minX - 1e-6 || item.minY < mat.minY - 1e-6 || item.maxX > mat.maxX + 1e-6 || item.maxY > mat.maxY + 1e-6)
  // As far on both sides, so that the mat stays in the middle.
  const reachX = Math.max(...[mat, ...things].flatMap(item => [center.x - item.minX, item.maxX - center.x])) + margin
  const reachY = Math.max(...[mat, ...things].flatMap(item => [center.y - item.minY, item.maxY - center.y])) + margin
  const desk = DESK_COLORS_HEX[settings.color]
  const keyColor = mostCommonKeyColor(keys)
  const shades = (color: string) => [.18, .24, .3, .36].flatMap(amount => [mixColor(color, '#000000', amount), mixColor(color, '#FFFFFF', amount)])
  const edges = [.16, .28, .4].flatMap(amount => [mixColor(matColor, '#000000', amount), mixColor(matColor, '#FFFFFF', amount)])
  return { color: settings.color, center, mat, matColor, keyboard, overflows,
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
 * Where the layout name ('title', upper left) or the author (lower right) goes on the mat, and how much smaller it is
 * drawn when it is longer than the mat. It keeps `nameInset` from the edges; where it would touch the keyboard or the
 * mouse, the nearest place on the mat where it does not.
 */
export function placeDeskName(corner: 'title' | 'author', size: { readonly width: number; readonly height: number }, mat: Bounds,
  obstacles: readonly Bounds[]): { readonly bounds: Bounds; readonly scale: number } {
  const { nameInset, nameEdge, nameGap } = DESK_TOKENS
  const scale = Math.min(1, (mat.maxX - mat.minX - 2 * nameInset) / size.width, (mat.maxY - mat.minY - 2 * nameInset) / size.height)
  const width = size.width * scale, height = size.height * scale
  const first = corner === 'title' ? { x: mat.minX + nameInset, y: mat.minY + nameInset }
    : { x: mat.maxX - nameInset - width, y: mat.maxY - nameInset - height }
  const free = ({ x, y }: Point) => obstacles.every(item => x + width <= item.minX - nameGap + 1e-9 || x >= item.maxX + nameGap - 1e-9
    || y + height <= item.minY - nameGap + 1e-9 || y >= item.maxY + nameGap - 1e-9)
  const xs = [first.x, mat.minX + nameEdge, mat.maxX - nameEdge - width, ...obstacles.flatMap(item => [item.minX - nameGap - width, item.maxX + nameGap])]
  const ys = [first.y, mat.minY + nameEdge, mat.maxY - nameEdge - height, ...obstacles.flatMap(item => [item.minY - nameGap - height, item.maxY + nameGap])]
  const place = xs.flatMap(x => ys.map(y => ({ x, y })))
    .filter(p => p.x >= mat.minX + nameEdge - 1e-9 && p.x + width <= mat.maxX - nameEdge + 1e-9
      && p.y >= mat.minY + nameEdge - 1e-9 && p.y + height <= mat.maxY - nameEdge + 1e-9 && free(p))
    .map(p => ({ p, away: Math.hypot(p.x - first.x, p.y - first.y) }))
    .reduce<{ p: Point; away: number } | undefined>((best, item) => !best || item.away < best.away - 1e-9 ? item : best, undefined)?.p ?? first
  return { bounds: { minX: place.x, minY: place.y, maxX: place.x + width, maxY: place.y + height }, scale }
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

export interface WoodGrain {
  readonly boards: readonly { readonly y: number; readonly height: number; readonly color: string }[]
  /** Lines of one width and colour share a path. */
  readonly lines: readonly { readonly d: string; readonly width: number; readonly color: string; readonly opacity: number }[]
  /** Where two boards meet. */
  readonly seams: readonly number[]
}
const BOARD = 7.6
const ROW = .19
const STEP = 6
/** `whole` lines run through: a wide one would show where it ends. */
const GRAIN_STYLES = [
  { width: .025, color: '#7A5230', opacity: .26 }, { width: .035, color: '#8A6038', opacity: .24 }, { width: .05, color: '#8F6840', opacity: .17 },
  { width: .03, color: '#F3DFC0', opacity: .32 }, { width: .28, color: '#94703F', opacity: .085, whole: true }, { width: .5, color: '#6F4A2A', opacity: .045, whole: true },
] as const

/**
 * Boards that lie across, with lines along the grain. Every line is worked out from its place relative to `center`, so
 * the same spot looks the same however large the image is. Ends beyond the area are not cut.
 */
export function computeWoodGrain(area: Bounds, center: Point): WoodGrain {
  const boards: WoodGrain['boards'][number][] = [], seams: number[] = []
  const paths = GRAIN_STYLES.map(() => '')
  const firstCell = Math.floor((area.minX - center.x) / STEP), lastCell = Math.ceil((area.maxX - center.x) / STEP) + 1
  // Half a board up, so that a seam does not run through the middle.
  for (let board = Math.floor((area.minY - center.y) / BOARD + .5); (board - .5) * BOARD < area.maxY - center.y; board++) {
    const top = (board - .5) * BOARD
    boards.push({ y: round(center.y + top), height: BOARD, color: mixColor(DESK_COLORS_HEX.wood, hash(board, 1) < .5 ? '#A97B4C' : '#EACFA6', .05 + .16 * hash(board, 2)) })
    seams.push(round(center.y + top))
    for (let row = 1; row * ROW < BOARD - .1; row++) {
      const base = row * ROW + (hash(board, row, 3) - .5) * ROW * .9
      const style = Math.floor(hash(board, row, 4) * GRAIN_STYLES.length)
      // Each line has its own places to end, not all of them in one column.
      const left = center.x + (hash(board, row, 5) - 1) * STEP
      // Neighbours bend together, and not at all at the edge of the board.
      const room = Math.min(1, base / 1.2, (BOARD - base) / 1.2)
      const at = (whole: number) => {
        const cell = whole + left / STEP - center.x / STEP
        const bend = wave(cell / 2.6 + base / 9, board * 7 + 5) * .5 + wave(cell / 1.3 + base / 5, board * 7 + 6) * .16
        return top + base + bend * room
      }
      const slope = (cell: number) => (at(cell + 1) - at(cell - 1)) / 2
      let open = false
      for (let cell = firstCell; cell < lastCell; cell++) {
        if (!('whole' in GRAIN_STYLES[style]) && wave(cell / 3.1, board * 131 + row * 17) < -.35) { open = false; continue }
        const y = (value: number) => round(center.y + value, 2)
        if (!open) {
          paths[style] += `M${round(left + cell * STEP, 2)} ${y(at(cell))}C${round(left + (cell + 1 / 3) * STEP, 2)} ${y(at(cell) + slope(cell) / 3)} `
          open = true
        } else paths[style] += 'S'
        paths[style] += `${round(left + (cell + 2 / 3) * STEP, 2)} ${y(at(cell + 1) - slope(cell + 1) / 3)} ${round(left + (cell + 1) * STEP, 2)} ${y(at(cell + 1))}`
      }
    }
  }
  return { boards, seams, lines: GRAIN_STYLES.map(({ width, color, opacity }, index) => ({ width, color, opacity, d: paths[index] })).filter(line => line.d) }
}
