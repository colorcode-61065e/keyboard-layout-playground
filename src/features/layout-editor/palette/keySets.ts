import { createDefaultKey } from '../../../core/model/defaults'
import type { Key, TomlRunDirection } from '../../../core/model/layout'
import { straightRuns } from '../templates/straightRuns'
import { KEY_PITCH_17MM } from './presets'
import type { KeyPalettePreset } from './presets'

export type KeySetId = 'blank'
export type KeySetPitch = '1u' | '17mm' | '16mm'
export const KEY_SET_IDS: readonly KeySetId[] = ['blank']
export const KEY_SET_PITCHES: readonly KeySetPitch[] = ['1u', '17mm', '16mm']
const PITCH_SCALE: Record<KeySetPitch, number> = { '1u': 1, '17mm': KEY_PITCH_17MM, '16mm': .84 }

export const BLANK_SET_MIN = 1
export const BLANK_SET_MAX = 20

/** Kept while the page is open; never part of the Document. */
export interface KeySetSettings {
  readonly pitch: KeySetPitch
  readonly columns: number
  readonly rows: number
}
export const DEFAULT_KEY_SET_SETTINGS: KeySetSettings = { pitch: '1u', columns: 5, rows: 5 }

/** One key of a set, in u at the 1u pitch, from the top left of the set. */
export interface KeySetKey {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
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

export function keySetKeys(id: KeySetId, { columns, rows }: Pick<KeySetSettings, 'columns' | 'rows'>): KeySetKey[] {
  switch (id) {
    case 'blank': {
      // A run needs three keys: a set one or two columns wide goes down its columns instead of along its rows.
      const byColumn = columns < 3 && rows >= 3
      return Array.from({ length: columns * rows }, (_, index) => ({
        x: byColumn ? Math.floor(index / rows) : index % columns,
        y: byColumn ? index % rows : Math.floor(index / columns), width: 1, height: 1 }))
    }
  }
}

/** To the six decimals of TOML, so that a product's error cannot keep keys from forming a [[run]]. */
const scaled = (value: number, scale: number) => Number((value * scale).toFixed(6))

/** The model has no pitch: every position and size is scaled, and the pitch, not each width, decides the kind of key. */
export function scaleKeySetKeys(source: readonly KeySetKey[], pitch: KeySetPitch): Key[] {
  const scale = PITCH_SCALE[pitch]
  return source.map(({ x, y, width, height }, index) => createDefaultKey({ id: `set-key-${index + 1}`,
    position: { x: scaled(x, scale), y: scaled(y, scale) },
    primary: { width: scaled(width, scale), height: scaled(height, scale) },
    ...(pitch === '1u' ? { profile: 'DSA', switchMount: 'mx' } : { profile: 'LAK', switchMount: 'choc-v2' }) }))
}

export function createKeySet(id: KeySetId, settings: KeySetSettings): KeySet {
  const scaledKeys = scaleKeySetKeys(keySetKeys(id, settings), settings.pitch)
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
