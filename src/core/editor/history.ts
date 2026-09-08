import { almostEqual, anglesAlmostEqual } from '../geometry/angle'
import { pointsAlmostEqual } from '../geometry/point'
import type { KeyGeometrySnapshot } from '../geometry/selection'
import type { GestureCommitResult } from './gesture'

export interface GeometryHistoryEntry {
  readonly targetKeyIds: readonly string[]
  readonly before: readonly KeyGeometrySnapshot[]
  readonly after: readonly KeyGeometrySnapshot[]
}

export interface HistoryState {
  readonly past: readonly GeometryHistoryEntry[]
  readonly future: readonly GeometryHistoryEntry[]
}

export interface HistoryResult<T extends KeyGeometrySnapshot = KeyGeometrySnapshot> {
  readonly history: HistoryState
  readonly geometry: readonly T[]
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
  })))
}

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

export function undo<T extends KeyGeometrySnapshot>(history: HistoryState, keys: readonly T[]): HistoryResult<T> {
  const entry = history.past.at(-1)
  if (entry === undefined) return { history, geometry: keys }
  const geometry = applyGeometryPatch(keys, entry.before)
  return { geometry, history: { past: history.past.slice(0, -1), future: [...history.future, entry] } }
}

export function redo<T extends KeyGeometrySnapshot>(history: HistoryState, keys: readonly T[]): HistoryResult<T> {
  const entry = history.future.at(-1)
  if (entry === undefined) return { history, geometry: keys }
  const geometry = applyGeometryPatch(keys, entry.after)
  return { geometry, history: { past: [...history.past, entry], future: history.future.slice(0, -1) } }
}
