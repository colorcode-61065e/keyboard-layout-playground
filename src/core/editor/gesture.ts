import type { Point } from '../model/geometry'
import { boundsAnchors } from '../geometry/rect'
import type { Anchor, Bounds } from '../geometry/rect'
import { resizePrimary } from '../geometry/resize'
import type { ResizeHandle, ResizePreviewResult } from '../geometry/resize'
import { rotateKeysIndividually } from '../geometry/rotation'
import { computeSelectionBounds } from '../geometry/selection'
import type { KeyGeometrySnapshot } from '../geometry/selection'
import { assertGridSpacing } from '../geometry/snap'
import { geometryAlmostEqual, snapshotGeometry } from './history'
import type { GeometryHistoryEntry } from './history'
import { previewMove, previewRotation } from './preview'
import type { MovePreviewOptions } from './preview'

export type GestureOptions =
  | ({ readonly kind: 'move' } & MovePreviewOptions)
  | { readonly kind: 'rotate-individual'; readonly anchor: Anchor; readonly referenceKeyId: string }
  | { readonly kind: 'rotate-selection'; readonly anchor: Anchor }
  | { readonly kind: 'resize'; readonly handle: ResizeHandle }

interface SessionBase {
  readonly pointerId: number
  readonly targetKeyIds: readonly string[]
  readonly startSnapshots: readonly KeyGeometrySnapshot[]
  readonly pointerStart: Point
}

export type GestureSession = SessionBase & (
  | Exclude<GestureOptions, { kind: 'rotate-selection' }>
  | { readonly kind: 'rotate-selection'; readonly anchor: Anchor; readonly startBounds: Bounds; readonly pivot: Point }
)

export type GestureCandidate =
  | { readonly valid: true; readonly geometry: readonly KeyGeometrySnapshot[]; readonly snappedCorner?: Point }
  | Extract<ResizePreviewResult, { valid: false }>

export interface GestureRuntime {
  readonly session: GestureSession
  readonly displayPreview: readonly KeyGeometrySnapshot[]
  readonly candidateValid: boolean
  /** The corner on the grid (World, after the move). Only while moving in `grid` mode. */
  readonly snappedCorner?: Point
}

export type GestureCommitResult =
  | { readonly status: 'committed'; readonly affectedKeyIds: readonly string[]; readonly before: readonly KeyGeometrySnapshot[]; readonly after: readonly KeyGeometrySnapshot[]; readonly patch: readonly KeyGeometrySnapshot[]; readonly historyEntry: GeometryHistoryEntry }
  | { readonly status: 'noop' | 'cancelled'; readonly geometry: readonly KeyGeometrySnapshot[] }

function requireFinitePoint(point: Point): void {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) throw new RangeError('Expected a finite World pointer')
}

function runtimeOf(session: GestureSession, candidate: GestureCandidate, fallback: readonly KeyGeometrySnapshot[]): GestureRuntime {
  if (!candidate.valid) return { session, candidateValid: false, displayPreview: fallback }
  return { session, candidateValid: true, displayPreview: candidate.geometry,
    ...(candidate.snappedCorner ? { snappedCorner: candidate.snappedCorner } : {}) }
}

/** Captures owned immutable start geometry. Caller replaces/drops this runtime on finish. */
export function beginGesture(
  keys: readonly KeyGeometrySnapshot[], targetKeyIds: readonly string[], pointerId: number,
  pointerStart: Point, options: GestureOptions,
): GestureRuntime {
  requireFinitePoint(pointerStart)
  const requested = new Set(targetKeyIds)
  const existing = new Set(keys.map(key => key.id))
  if (requested.size === 0 || existing.size !== keys.length || [...requested].some(id => !existing.has(id))) {
    throw new RangeError('Gesture requires nonempty, existing, unique model targets')
  }
  const startSnapshots = snapshotGeometry(keys.filter(key => requested.has(key.id)))
  const base: SessionBase = {
    pointerId, pointerStart: Object.freeze({ ...pointerStart }), startSnapshots,
    targetKeyIds: Object.freeze(startSnapshots.map(key => key.id)),
  }
  let session: GestureSession
  switch (options.kind) {
    case 'move':
      if (!requested.has(options.anchorKeyId)) throw new RangeError('Move Anchor Key must belong to targets')
      assertGridSpacing(options.gridSpacing)
      session = { ...base, ...options, gridSpacing: Object.freeze({ ...options.gridSpacing }) }
      break
    case 'rotate-individual':
      if (!requested.has(options.referenceKeyId)) throw new RangeError('Rotation Reference Key must belong to targets')
      session = { ...base, ...options }
      break
    case 'rotate-selection': {
      const startBounds = computeSelectionBounds(startSnapshots)
      if (startBounds === undefined) throw new RangeError('Selection rotation requires bounds')
      session = { ...base, ...options, startBounds: Object.freeze(startBounds), pivot: Object.freeze(boundsAnchors(startBounds)[options.anchor]) }
      break
    }
    case 'resize':
      if (startSnapshots.length !== 1) throw new RangeError('Resize requires exactly one target')
      session = { ...base, ...options }
      break
  }
  const frozenSession = Object.freeze(session)
  return runtimeOf(frozenSession, evaluateGesture(frozenSession, pointerStart), startSnapshots)
}

/** The sole candidate evaluation path: no display preview or prior candidate is an input. */
export function evaluateGesture(session: GestureSession, pointerCurrent: Point): GestureCandidate {
  const { startSnapshots, pointerStart } = session
  if (session.kind === 'resize') {
    const result = resizePrimary(startSnapshots[0], session.handle, pointerCurrent)
    return result.valid ? { valid: true, geometry: snapshotGeometry([result.geometry]) } : result
  }
  requireFinitePoint(pointerCurrent)
  let geometry: readonly KeyGeometrySnapshot[]
  switch (session.kind) {
    case 'move': {
      const move = previewMove(startSnapshots, pointerStart, pointerCurrent, session)
      return { valid: true, geometry: snapshotGeometry(move.geometry),
        ...(move.snappedCorner ? { snappedCorner: Object.freeze(move.snappedCorner) } : {}) }
    }
    case 'rotate-individual': geometry = rotateKeysIndividually(startSnapshots, session.anchor, session.referenceKeyId, pointerStart, pointerCurrent); break
    case 'rotate-selection': geometry = previewRotation(startSnapshots, pointerStart, pointerCurrent, session.pivot); break
  }
  return { valid: true, geometry: snapshotGeometry(geometry) }
}

export function updateGesture(runtime: GestureRuntime, pointerCurrent: Point): GestureRuntime {
  return runtimeOf(runtime.session, evaluateGesture(runtime.session, pointerCurrent), runtime.displayPreview)
}

export function cancelGesture(runtime: GestureRuntime): GestureCommitResult {
  return { status: 'cancelled', geometry: runtime.session.startSnapshots }
}

/** Re-evaluate pointerup, never commit the last displayed preview. No persistent writes. */
export function commitGesture(runtime: GestureRuntime, pointerCurrent: Point): GestureCommitResult {
  const candidate = evaluateGesture(runtime.session, pointerCurrent)
  if (!candidate.valid) return cancelGesture(runtime)
  const before = runtime.session.startSnapshots
  const after = candidate.geometry
  if (before.every((key, i) => geometryAlmostEqual(key, after[i]))) return { status: 'noop', geometry: before }
  const affectedKeyIds = runtime.session.targetKeyIds
  const historyEntry = Object.freeze({ targetKeyIds: affectedKeyIds, before, after })
  return { status: 'committed', affectedKeyIds, before, after, patch: after, historyEntry }
}
