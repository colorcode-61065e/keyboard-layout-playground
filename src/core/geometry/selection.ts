import type { KeyShape, Point } from '../model/geometry'
import { shapeRectangles } from './keyShape'
import { boundsAnchors, boundsVertices, pointsBounds } from './rect'
import type { Anchor, Bounds } from './rect'
import { localToWorld } from './transform'

/** Geometry input only, not a persistent Key model. Requires valid geometry and unique IDs. */
export interface KeyGeometrySnapshot {
  readonly id: string
  readonly position: Point
  readonly rotation: number
  readonly shape: KeyShape
}

/** Primary vertices followed by secondary vertices, clockwise from each top-left. */
export function keyWorldVertices(key: KeyGeometrySnapshot): Point[] {
  return shapeRectangles(key.shape).flatMap(rect =>
    boundsVertices(rect).map(point => localToWorld(point, key.position, key.rotation)))
}

/** The four vertices of the Primary Rectangle, clockwise from the rotation origin (its Local top-left). */
export function keyPrimaryWorldVertices(key: KeyGeometrySnapshot): Point[] {
  const { width, height } = key.shape.primary
  return boundsVertices({ minX: 0, minY: 0, maxX: width, maxY: height })
    .map(point => localToWorld(point, key.position, key.rotation))
}

export function keyWorldBounds(key: KeyGeometrySnapshot): Bounds {
  // A valid Key always has the four primary vertices.
  return pointsBounds(keyWorldVertices(key))!
}

/** Shared by Selection and Group callers; decorations are not geometry inputs. */
export function computeSelectionBounds(keys: readonly KeyGeometrySnapshot[]): Bounds | undefined {
  return pointsBounds(keys.flatMap(keyWorldVertices))
}

export function selectionAnchors(keys: readonly KeyGeometrySnapshot[]): Record<Anchor, Point> | undefined {
  const bounds = computeSelectionBounds(keys)
  return bounds === undefined ? undefined : boundsAnchors(bounds)
}
