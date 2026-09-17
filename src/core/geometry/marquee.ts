import type { Point } from '../model/geometry'
import type { KeyGeometrySnapshot } from './selection'
import type { Bounds } from './rect'
import { boundsVertices } from './rect'
import { shapeRectangles } from './keyShape'
import { localToWorld } from './transform'
import { GEOMETRY_EPSILON } from './angle'

export function marqueeBounds(start: Point, current: Point): Bounds {
  return { minX: Math.min(start.x, current.x), minY: Math.min(start.y, current.y),
    maxX: Math.max(start.x, current.x), maxY: Math.max(start.y, current.y) }
}

/** SAT includes boundary contact. World axes are the broad phase; rotated edge normals reject AABB false hits. */
function rectangleIntersects(bounds: Bounds, corners: readonly Point[]): boolean {
  const box = boundsVertices(bounds)
  const axes = [{ x: 1, y: 0 }, { x: 0, y: 1 }, ...[0, 1].map(i => {
    const dx = corners[i + 1].x - corners[i].x, dy = corners[i + 1].y - corners[i].y
    const length = Math.hypot(dx, dy)
    return { x: -dy / length, y: dx / length }
  })]
  return axes.every(axis => {
    const a = corners.map(point => point.x * axis.x + point.y * axis.y)
    const b = box.map(point => point.x * axis.x + point.y * axis.y)
    return Math.max(...a) >= Math.min(...b) - GEOMETRY_EPSILON
      && Math.max(...b) >= Math.min(...a) - GEOMETRY_EPSILON
  })
}

export function marqueeHitKeys(keys: readonly KeyGeometrySnapshot[], bounds: Bounds): string[] {
  return keys.filter(key => shapeRectangles(key.shape).some(rect =>
    rectangleIntersects(bounds, boundsVertices(rect).map(point => localToWorld(point, key.position, key.rotation)))))
    .map(key => key.id)
}
