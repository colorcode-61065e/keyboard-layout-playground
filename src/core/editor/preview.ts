import type { GridSpacing } from '../units/measurement'
import type { Point } from '../model/geometry'
import { GEOMETRY_EPSILON } from '../geometry/angle'
import { addPoints, subtractPoints } from '../geometry/point'
import { pointerRotationDelta, rotateKeysAroundPivot } from '../geometry/rotation'
import { pointsBounds } from '../geometry/rect'
import { keyPrimaryWorldVertices } from '../geometry/selection'
import type { KeyGeometrySnapshot } from '../geometry/selection'
import { snapAxisAlignedCorners, snapRotatedCorners, snapTranslation } from '../geometry/snap'
import type { CornerSnap, SnapMode } from '../geometry/snap'

export interface MovePreviewOptions {
  readonly snapMode: SnapMode
  readonly gridSpacing: Readonly<GridSpacing>
  readonly anchorKeyId: string
}

export interface MovePreview {
  readonly geometry: KeyGeometrySnapshot[]
  /** The Anchor Key's corner that is on the grid (World, after the move). Only in `grid` mode. */
  readonly snappedCorner?: Point
}

function snapKeyCorners(key: KeyGeometrySnapshot, rawDelta: Point, spacing: Readonly<GridSpacing>): CornerSnap {
  const vertices = keyPrimaryWorldVertices(key)
  const nearestQuarterTurn = Math.round(key.rotation / 90) * 90
  return Math.abs(key.rotation - nearestQuarterTurn) <= GEOMETRY_EPSILON
    ? snapAxisAlignedCorners(pointsBounds(vertices)!, rawDelta, spacing)
    : snapRotatedCorners(vertices, rawDelta, spacing)
}

/** Pass the same gesture-start snapshots, pointerStart and options on every evaluation. */
export function previewMove(
  startKeys: readonly KeyGeometrySnapshot[], pointerStart: Point, pointerCurrent: Point,
  options: MovePreviewOptions,
): MovePreview {
  const anchor = startKeys.find(key => key.id === options.anchorKeyId)
  if (anchor === undefined) throw new RangeError('Anchor Key must belong to the target keys')
  const rawDelta = subtractPoints(pointerCurrent, pointerStart)
  const snap = options.snapMode === 'grid' ? snapKeyCorners(anchor, rawDelta, options.gridSpacing) : undefined
  const delta = snap?.translation ?? snapTranslation(anchor.position, rawDelta, options.snapMode, options.gridSpacing)
  return { geometry: startKeys.map(key => ({ ...key, position: addPoints(key.position, delta) })),
    ...(snap ? { snappedCorner: snap.corner } : {}) }
}

/** Fixed World pivot from gesture start; works for one Key or a Selection/Group. */
export function previewRotation(
  startKeys: readonly KeyGeometrySnapshot[], pointerStart: Point, pointerCurrent: Point, pivot: Point,
): KeyGeometrySnapshot[] {
  return rotateKeysAroundPivot(startKeys, pivot, pointerRotationDelta(pivot, pointerStart, pointerCurrent))
}

// resizePrimary and rotateKeysIndividually already accept start snapshots and current
// World pointers directly; they need no additional preview wrapper or runtime state.
