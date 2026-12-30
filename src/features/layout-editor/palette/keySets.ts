import { createDefaultKey } from '../../../core/model/defaults'
import type { Key, TomlRunDirection } from '../../../core/model/layout'
import { straightRuns } from '../templates/straightRuns'
import { KEY_PITCH_17MM } from './presets'
import type { KeyPalettePreset } from './presets'

/** In the order of the cards. */
export const KEY_SET_IDS = ['blank', 'numpad', 'alphas', 'alphas-ortho', 'numbers', 'function-row', 'bottom-row-625', 'bottom-row-7',
  'modifiers-left', 'modifiers-right', 'arrows', 'navigation'] as const
export type KeySetId = typeof KEY_SET_IDS[number]
export type KeySetPitch = '1u' | '17mm' | '16mm'
export const KEY_SET_PITCHES: readonly KeySetPitch[] = ['1u', '17mm', '16mm']
const PITCH_SCALE: Record<KeySetPitch, number> = { '1u': 1, '17mm': KEY_PITCH_17MM, '16mm': .84 }

export const BLANK_SET_MIN = 1
export const BLANK_SET_MAX = 20

/** Kept while the page is open; never part of the Document. */
export interface KeySetSettings {
  readonly pitch: KeySetPitch
  readonly columns: number
  readonly rows: number
  /** Whether the keys carry their legends; the blank set has none. */
  readonly legends: boolean
}
export const DEFAULT_KEY_SET_SETTINGS: KeySetSettings = { pitch: '1u', columns: 5, rows: 5, legends: true }

/** One key of a set, in u at the 1u pitch, from the top left of the set. */
export interface KeySetKey {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly legend?: string
}

/** Consecutive keys of a set that are written as one TOML run. */
export interface KeySetRun {
  readonly start: number
  readonly length: number
  readonly direction: TomlRunDirection
}

/** A set with its settings applied: what one placement adds. The keys' ids are placeholders. */
export interface KeySet {
  readonly id: KeySetId
  readonly settings: KeySetSettings
  /** The rectangle around every key. Its top left is (0, 0). */
  readonly width: number
  readonly height: number
  readonly keys: readonly Key[]
  readonly runs: readonly KeySetRun[]
}

/** What the palette hands to a placement. */
export type PlacementItem = KeyPalettePreset | KeySet
export const isKeySet = (item: PlacementItem): item is KeySet => 'keys' in item

/** A row of keys that touch: a legend for each 1u key, or a legend and a width. */
const row = (x: number, y: number, keys: readonly (string | readonly [legend: string, width: number])[]): KeySetKey[] => keys.map(key => {
  const [legend, width] = typeof key === 'string' ? [key, 1] : key
  const result = { x, y, width, height: 1, ...(legend ? { legend } : {}) }
  x += width
  return result
})

const KEYS: Record<Exclude<KeySetId, 'blank'>, readonly KeySetKey[]> = {
  numpad: [...row(0, 0, ['Num', '/', '*', '-']), ...row(0, 1, ['7', '8', '9']), { x: 3, y: 1, width: 1, height: 2, legend: '+' },
    ...row(0, 2, ['4', '5', '6']), ...row(0, 3, ['1', '2', '3']), { x: 3, y: 3, width: 1, height: 2, legend: 'Enter' }, ...row(0, 4, [['0', 2], '.'])],
  alphas: [...row(0, 0, [...'QWERTYUIOP']), ...row(.25, 1, [...'ASDFGHJKL']), ...row(.75, 2, [...'ZXCVBNM'])],
  'alphas-ortho': [...row(0, 0, [...'QWERTYUIOP']), ...row(0, 1, [...'ASDFGHJKL;']), ...row(0, 2, [...'ZXCVBNM,./'])],
  numbers: row(0, 0, [...'1234567890']),
  'function-row': [...row(0, 0, ['Esc']), ...row(2, 0, ['F1', 'F2', 'F3', 'F4']), ...row(6.5, 0, ['F5', 'F6', 'F7', 'F8']),
    ...row(11, 0, ['F9', 'F10', 'F11', 'F12'])],
  'bottom-row-625': row(0, 0, [['Ctrl', 1.25], ['Win', 1.25], ['Alt', 1.25], ['', 6.25], ['Alt', 1.25], ['Win', 1.25], ['Menu', 1.25], ['Ctrl', 1.25]]),
  'bottom-row-7': row(0, 0, [['Ctrl', 1.5], 'Win', ['Alt', 1.5], ['', 7], ['Alt', 1.5], 'Win', ['Ctrl', 1.5]]),
  'modifiers-left': [...row(0, 0, ['~']), ...row(0, 1, [['Tab', 1.5]]), ...row(0, 2, [['Caps', 1.75]]), ...row(0, 3, [['Shift', 2.25]])],
  'modifiers-right': [...row(1.75, 0, ['-', '=', ['Backspace', 2]]), ...row(2.25, 1, ['[', ']', ['\\', 1.5]]),
    ...row(1.5, 2, [';', "'", ['Enter', 2.25]]), ...row(0, 3, [',', '.', '/', ['Shift', 2.75]])],
  arrows: [...row(1, 0, ['↑']), ...row(0, 1, ['←', '↓', '→'])],
  navigation: [...row(0, 0, ['Insert', 'Home', 'PgUp']), ...row(0, 1, ['Delete', 'End', 'PgDn'])],
}

export function keySetKeys(id: KeySetId, { columns, rows }: Pick<KeySetSettings, 'columns' | 'rows'>): readonly KeySetKey[] {
  if (id !== 'blank') return KEYS[id]
  // A run needs three keys: a set one or two columns wide goes down its columns instead of along its rows.
  const byColumn = columns < 3 && rows >= 3
  return Array.from({ length: columns * rows }, (_, index) => ({
    x: byColumn ? Math.floor(index / rows) : index % columns,
    y: byColumn ? index % rows : Math.floor(index / columns), width: 1, height: 1 }))
}

/** To the six decimals of TOML, so that a product's error cannot keep keys from forming a [[run]]. */
const scaled = (value: number, scale: number) => Number((value * scale).toFixed(6))

/** The model has no pitch: every position and size is scaled, and the pitch, not each width, decides the kind of key. */
export function scaleKeySetKeys(source: readonly KeySetKey[], pitch: KeySetPitch, legends: boolean): Key[] {
  const scale = PITCH_SCALE[pitch]
  return source.map(({ x, y, width, height, legend }, index) => {
    const key = createDefaultKey({ id: `set-key-${index + 1}`,
      position: { x: scaled(x, scale), y: scaled(y, scale) },
      primary: { width: scaled(width, scale), height: scaled(height, scale) },
      ...(pitch === '1u' ? { profile: 'DSA', switchMount: 'mx' } : { profile: 'LAK', switchMount: 'choc-v2' }) })
    if (legends && legend) key.legend.text.center = legend
    return key
  })
}

export function createKeySet(id: KeySetId, settings: KeySetSettings): KeySet {
  const scaledKeys = scaleKeySetKeys(keySetKeys(id, settings), settings.pitch, settings.legends)
  // Runs come first, as in the templates: TOML writes every run before the first standalone key.
  const blocks = straightRuns(scaledKeys)
  const inRun = new Set(blocks.flatMap(block => block.keys))
  const keys = [...blocks.flatMap(block => block.keys), ...scaledKeys.filter(key => !inRun.has(key))]
  let start = 0
  const runs = blocks.map(({ keys: members, direction }) => {
    const run = { start, length: members.length, direction }
    start += members.length
    return run
  })
  return { id, settings, keys, runs,
    width: Math.max(...keys.map(key => key.position.x + key.shape.primary.width)),
    height: Math.max(...keys.map(key => key.position.y + key.shape.primary.height)) }
}

/** The rectangle a placement centres on the pointer and snaps: a set's bounds, or the key's Primary. */
export function placementSize(item: PlacementItem): { readonly width: number; readonly height: number } {
  return isKeySet(item) ? { width: item.width, height: item.height } : item.shape.primary
}
