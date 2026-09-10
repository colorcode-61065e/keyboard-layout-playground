import type { GridSpacing } from '../units/measurement'
import type { Point } from '../model/geometry'
import { addPoints, subtractPoints } from '../geometry/point'
import { pointerRotationDelta, rotateKeysAroundPivot } from '../geometry/rotation'
import type { KeyGeometrySnapshot } from '../geometry/selection'
import { snapTranslation } from '../geometry/snap'
import type { SnapMode } from '../geometry/snap'

export interface MovePreviewOptions {
  readonly snapMode: SnapMode
  readonly gridSpacing: Readonly<GridSpacing>
  readonly anchorKeyId: string
}

/** Pass the same gesture-start snapshots, pointerStart and options on every evaluation. */
export function previewMove(
  startKeys: readonly KeyGeometrySnapshot[], pointerStart: Point, pointerCurrent: Point,
  options: MovePreviewOptions,
): KeyGeometrySnapshot[] {
  const anchor = startKeys.find(key => key.id === options.anchorKeyId)
  if (anchor === undefined) throw new RangeError('Anchor Key must belong to the target keys')
  const delta = snapTranslation(anchor.position, subtractPoints(pointerCurrent, pointerStart), options.snapMode, options.gridSpacing)
  return startKeys.map(key => ({ ...key, position: addPoints(key.position, delta) }))
}

/** Fixed World pivot from gesture start; works for one Key or a Selection/Group. */
export function previewRotation(
  startKeys: readonly KeyGeometrySnapshot[], pointerStart: Point, pointerCurrent: Point, pivot: Point,
): KeyGeometrySnapshot[] {
  return rotateKeysAroundPivot(startKeys, pivot, pointerRotationDelta(pivot, pointerStart, pointerCurrent))
}

// resizePrimary and rotateKeysIndividually already accept start snapshots and current
// World pointers directly; they need no additional preview wrapper or runtime state.
