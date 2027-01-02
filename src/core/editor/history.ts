import { almostEqual, anglesAlmostEqual } from '../geometry/angle'
import { pointsAlmostEqual } from '../geometry/point'
import type { KeyGeometrySnapshot } from '../geometry/selection'
import { layoutItems, mapLayoutItems } from '../model/items'
import type { Key, KeyboardLayout, LayoutPart } from '../model/layout'
import type { GestureCommitResult } from './gesture'

export interface GeometryHistoryEntry {
  readonly kind?: 'geometry'
  readonly targetKeyIds: readonly string[]
  readonly before: readonly KeyGeometrySnapshot[]
  readonly after: readonly KeyGeometrySnapshot[]
}

export interface KeyHistoryEntry {
  readonly kind: 'key'
  readonly targetKeyIds: readonly string[]
  readonly before: readonly Key[]
  readonly after: readonly Key[]
}

export interface DocumentHistoryEntry {
  readonly kind: 'document'
  readonly targetKeyIds: readonly string[]
  /** Empty compatibility fields keep partial-Key History readers type-safe. */
  readonly before: readonly never[]
  readonly after: readonly never[]
  readonly beforeLayout: KeyboardLayout
  readonly afterLayout: KeyboardLayout
}

export type HistoryEntry = GeometryHistoryEntry | KeyHistoryEntry | DocumentHistoryEntry

export interface HistoryState {
  readonly past: readonly HistoryEntry[]
  readonly future: readonly HistoryEntry[]
}

export interface HistoryResult<T extends KeyGeometrySnapshot = KeyGeometrySnapshot> {
  readonly history: HistoryState
  readonly geometry: readonly T[]
}

export interface DocumentHistoryResult {
  readonly history: HistoryState
  readonly layout: KeyboardLayout
}

/** Own and freeze all nested geometry, so caller/model changes cannot rewrite a session or history. */
export function snapshotGeometry(keys: readonly KeyGeometrySnapshot[]): readonly KeyGeometrySnapshot[] {
  return Object.freeze(keys.map(key => Object.freeze({
    id: key.id,
    position: Object.freeze({ ...key.position }),
    rotation: key.rotation,
    shape: Object.freeze({
      primary: Object.freeze({ ...key.shape.primary }), stepped: key.shape.stepped,
      ...(key.shape.secondary ? { secondary: Object.freeze({ ...key.shape.secondary }) } : {}),
    }),
    ...(key.circle ? { circle: Object.freeze({ ...key.circle,
      ...(key.circle.offset ? { offset: Object.freeze({ ...key.circle.offset }) } : {}) }) } : {}),
  })))
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

/** Full Formal Key snapshots are used by mixed geometry/property document history. */
export function snapshotKeys(keys: readonly Key[]): readonly Key[] {
  return deepFreeze(structuredClone(keys))
}

export function snapshotParts(parts: readonly LayoutPart[]): readonly LayoutPart[] {
  return deepFreeze(structuredClone(parts))
}

/** Document operations own a complete immutable snapshot, including compatibility metadata. */
export function snapshotLayout(layout: KeyboardLayout): KeyboardLayout {
  return deepFreeze(structuredClone(layout))
}

const CENTRED = Object.freeze({ x: 0, y: 0 })

export function geometryAlmostEqual(a: KeyGeometrySnapshot, b: KeyGeometrySnapshot): boolean {
  const sa = a.shape.secondary
  const sb = b.shape.secondary
  return a.id === b.id && pointsAlmostEqual(a.position, b.position)
    && anglesAlmostEqual(a.rotation, b.rotation)
    && almostEqual(a.shape.primary.width, b.shape.primary.width)
    && almostEqual(a.shape.primary.height, b.shape.primary.height)
    && a.shape.stepped === b.shape.stepped
    && (sa === undefined ? sb === undefined : sb !== undefined
      && almostEqual(sa.offsetX, sb.offsetX) && almostEqual(sa.offsetY, sb.offsetY)
      && almostEqual(sa.width, sb.width) && almostEqual(sa.height, sb.height))
    && (a.circle === undefined ? b.circle === undefined : b.circle !== undefined
      && almostEqual(a.circle.diameter, b.circle.diameter)
      && pointsAlmostEqual(a.circle.offset ?? CENTRED, b.circle.offset ?? CENTRED))
}

/** Geometry-only patch: validate every ID before applying any replacement. */
export function applyGeometryPatch<T extends KeyGeometrySnapshot>(keys: readonly T[], patch: readonly KeyGeometrySnapshot[]): T[] {
  const currentIds = new Set(keys.map(key => key.id))
  const replacements = new Map(patch.map(key => [key.id, key]))
  if (currentIds.size !== keys.length || replacements.size !== patch.length
    || patch.some(key => !currentIds.has(key.id))) throw new RangeError('Geometry patch requires unique, existing target IDs')
  return keys.map(key => {
    const replacement = replacements.get(key.id)
    if (replacement === undefined) return key
    // Preserve non-geometry fields of a caller's structurally compatible Key.
    const [copy] = snapshotGeometry([replacement])
    return { ...key, position: copy.position, rotation: copy.rotation, shape: copy.shape }
  })
}

/** The same patch on keys and parts alike. A gesture never changes a circle. */
export function applyLayoutGeometryPatch(layout: KeyboardLayout, patch: readonly KeyGeometrySnapshot[]): KeyboardLayout {
  const patched = new Map(applyGeometryPatch<KeyGeometrySnapshot>(layoutItems(layout), patch).map(item => [item.id, item]))
  const changed = new Set(patch.map(item => item.id))
  return mapLayoutItems(layout, item => {
    if (!changed.has(item.id)) return item
    const { position, rotation, shape } = patched.get(item.id)!
    return { ...item, position, rotation, shape }
  })
}

export function createHistory(): HistoryState {
  return { past: [], future: [] }
}

/** Only actual commits enter history; no-op/cancel preserve the redo branch. */
export function pushHistory(history: HistoryState, result: GestureCommitResult): HistoryState {
  if (result.status !== 'committed') return history
  const entry = result.historyEntry
  return {
    past: [...history.past, Object.freeze({ targetKeyIds: Object.freeze([...entry.targetKeyIds]), before: snapshotGeometry(entry.before), after: snapshotGeometry(entry.after) })],
    future: [],
  }
}

export function pushKeyHistory(history: HistoryState, before: readonly Key[], after: readonly Key[]): HistoryState {
  if (before.length === 0 || before.length !== after.length
    || before.some((key, index) => key.id !== after[index].id)) {
    throw new RangeError('Key history requires matching, ordered target snapshots')
  }
  const entry: KeyHistoryEntry = Object.freeze({ kind: 'key',
    targetKeyIds: Object.freeze(before.map(key => key.id)), before: snapshotKeys(before), after: snapshotKeys(after) })
  return { past: [...history.past, entry], future: [] }
}

export function pushDocumentHistory(history: HistoryState, before: KeyboardLayout, after: KeyboardLayout,
  targetKeyIds: readonly string[]): HistoryState {
  const entry: DocumentHistoryEntry = Object.freeze({ kind: 'document',
    targetKeyIds: Object.freeze([...targetKeyIds]),
    before: Object.freeze([]), after: Object.freeze([]),
    beforeLayout: snapshotLayout(before), afterLayout: snapshotLayout(after) })
  return { past: [...history.past, entry], future: [] }
}

export function applyKeyPatch(keys: readonly Key[], patch: readonly Key[]): Key[] {
  const currentIds = new Set(keys.map(key => key.id))
  const replacements = new Map(patch.map(key => [key.id, key]))
  if (currentIds.size !== keys.length || replacements.size !== patch.length
    || patch.some(key => !currentIds.has(key.id))) throw new RangeError('Key patch requires unique, existing target IDs')
  return keys.map(key => {
    const replacement = replacements.get(key.id)
    return replacement === undefined ? key : snapshotKeys([replacement])[0]
  })
}

function applyEntryPatch<T extends KeyGeometrySnapshot>(keys: readonly T[], entry: HistoryEntry,
  patch: GeometryHistoryEntry['before'] | KeyHistoryEntry['before']): T[] {
  if (entry.kind === 'document') throw new RangeError('Document history requires the document undo/redo path')
  if (entry.kind === 'key') return applyKeyPatch(keys as unknown as readonly Key[], patch as readonly Key[]) as unknown as T[]
  return applyGeometryPatch(keys, patch as readonly KeyGeometrySnapshot[])
}


function applyDocumentEntry(layout: KeyboardLayout, entry: HistoryEntry,
  direction: 'before' | 'after'): KeyboardLayout {
  if (entry.kind === 'document') return snapshotLayout(direction === 'before' ? entry.beforeLayout : entry.afterLayout)
  const patch = entry[direction]
  return entry.kind === 'key'
    ? { ...layout, keys: applyKeyPatch(layout.keys, patch as readonly Key[]) }
    : applyLayoutGeometryPatch(layout, patch as readonly KeyGeometrySnapshot[])
}

export function undoDocument(history: HistoryState, layout: KeyboardLayout): DocumentHistoryResult {
  const entry = history.past.at(-1)
  if (entry === undefined) return { history, layout }
  return { layout: applyDocumentEntry(layout, entry, 'before'),
    history: { past: history.past.slice(0, -1), future: [...history.future, entry] } }
}

export function redoDocument(history: HistoryState, layout: KeyboardLayout): DocumentHistoryResult {
  const entry = history.future.at(-1)
  if (entry === undefined) return { history, layout }
  return { layout: applyDocumentEntry(layout, entry, 'after'),
    history: { past: [...history.past, entry], future: history.future.slice(0, -1) } }
}

export function undo<T extends KeyGeometrySnapshot>(history: HistoryState, keys: readonly T[]): HistoryResult<T> {
  const entry = history.past.at(-1)
  if (entry === undefined) return { history, geometry: keys }
  const geometry = applyEntryPatch(keys, entry, entry.before)
  return { geometry, history: { past: history.past.slice(0, -1), future: [...history.future, entry] } }
}

export function redo<T extends KeyGeometrySnapshot>(history: HistoryState, keys: readonly T[]): HistoryResult<T> {
  const entry = history.future.at(-1)
  if (entry === undefined) return { history, geometry: keys }
  const geometry = applyEntryPatch(keys, entry, entry.after)
  return { geometry, history: { past: [...history.past, entry], future: history.future.slice(0, -1) } }
}
