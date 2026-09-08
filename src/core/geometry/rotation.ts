import type { Point } from '../model/geometry'
import { GEOMETRY_EPSILON, normalizeDegrees, radiansToDegrees, shortestAngleDegrees } from './angle'
import { localShapeBounds } from './keyShape'
import { subtractPoints } from './point'
import { boundsAnchors } from './rect'
import type { Anchor } from './rect'
import { selectionAnchors } from './selection'
import type { KeyGeometrySnapshot } from './selection'
import { localToWorld } from './transform'

/** Only start/current World points matter; there is no accumulated angle or previous preview. */
export function pointerRotationDelta(pivot: Point, pointerStart: Point, pointerCurrent: Point): number {
  const start = subtractPoints(pointerStart, pivot)
  const current = subtractPoints(pointerCurrent, pivot)
  // Numerical degeneracy in World units, not the Editor's screen-space interaction radius.
  if (Math.hypot(start.x, start.y) <= GEOMETRY_EPSILON
    || Math.hypot(current.x, current.y) <= GEOMETRY_EPSILON) return 0
  return shortestAngleDegrees(radiansToDegrees(
    Math.atan2(current.y, current.x) - Math.atan2(start.y, start.x)))
}

export function keyAnchorWorld(key: KeyGeometrySnapshot, anchor: Anchor): Point {
  return localToWorld(boundsAnchors(localShapeBounds(key.shape))[anchor], key.position, key.rotation)
}

/** Always pass gesture-start geometry and a fixed World pivot. Shape is shared, never mutated. */
export function rotateKeyAroundPivot(key: KeyGeometrySnapshot, pivot: Point, deltaAngle: number): KeyGeometrySnapshot {
  return {
    ...key,
    position: localToWorld(subtractPoints(key.position, pivot), pivot, deltaAngle),
    rotation: normalizeDegrees(key.rotation + deltaAngle),
  }
}

/** Recomputes the pivot from the supplied start snapshot, never from a previous preview. */
export function rotateKeyAroundAnchor(key: KeyGeometrySnapshot, anchor: Anchor, deltaAngle: number): KeyGeometrySnapshot {
  return rotateKeyAroundPivot(key, keyAnchorWorld(key, anchor), deltaAngle)
}

export function rotateKeysIndividually(
  keys: readonly KeyGeometrySnapshot[], anchor: Anchor, referenceKeyId: string,
  pointerStart: Point, pointerCurrent: Point,
): KeyGeometrySnapshot[] {
  const reference = keys.find(key => key.id === referenceKeyId)
  if (reference === undefined) throw new RangeError('Rotation Reference Key must belong to the target keys')
  const deltaAngle = pointerRotationDelta(keyAnchorWorld(reference, anchor), pointerStart, pointerCurrent)
  return keys.map(key => rotateKeyAroundAnchor(key, anchor, deltaAngle))
}

/** Selection and Group use the same rigid rotation primitive. */
export function rotateKeysAroundPivot(
  keys: readonly KeyGeometrySnapshot[], pivot: Point, deltaAngle: number,
): KeyGeometrySnapshot[] {
  return keys.map(key => rotateKeyAroundPivot(key, pivot, deltaAngle))
}

/** Bounds and pivot come from gesture-start keys. An empty Selection has no rotation pivot. */
export function rotateSelectionAroundAnchor(
  keys: readonly KeyGeometrySnapshot[], anchor: Anchor, deltaAngle: number,
): KeyGeometrySnapshot[] | undefined {
  const anchors = selectionAnchors(keys)
  return anchors === undefined ? undefined : rotateKeysAroundPivot(keys, anchors[anchor], deltaAngle)
}
