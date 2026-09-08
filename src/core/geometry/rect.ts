import type { Point } from '../model/geometry'
import { GEOMETRY_EPSILON } from './angle'

/** Axis-aligned rectangle, in the coordinate system of its caller. */
export interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export type Anchor =
  | 'top-left' | 'top-center' | 'top-right'
  | 'center-left' | 'center' | 'center-right'
  | 'bottom-left' | 'bottom-center' | 'bottom-right'

export function boundsMidpoint(bounds: Bounds): Point {
  return { x: bounds.minX / 2 + bounds.maxX / 2, y: bounds.minY / 2 + bounds.maxY / 2 }
}

export function boundsAnchors(bounds: Bounds): Record<Anchor, Point> {
  const { minX, minY, maxX, maxY } = bounds
  const { x, y } = boundsMidpoint(bounds)
  return {
    'top-left': { x: minX, y: minY },
    'top-center': { x, y: minY },
    'top-right': { x: maxX, y: minY },
    'center-left': { x: minX, y },
    center: { x, y },
    'center-right': { x: maxX, y },
    'bottom-left': { x: minX, y: maxY },
    'bottom-center': { x, y: maxY },
    'bottom-right': { x: maxX, y: maxY },
  }
}

export function containsPoint(bounds: Bounds, point: Point): boolean {
  return point.x >= bounds.minX - GEOMETRY_EPSILON
    && point.x <= bounds.maxX + GEOMETRY_EPSILON
    && point.y >= bounds.minY - GEOMETRY_EPSILON
    && point.y <= bounds.maxY + GEOMETRY_EPSILON
}

/** Clockwise corners, starting at top-left. */
export function boundsVertices(bounds: Bounds): Point[] {
  return [
    { x: bounds.minX, y: bounds.minY },
    { x: bounds.maxX, y: bounds.minY },
    { x: bounds.maxX, y: bounds.maxY },
    { x: bounds.minX, y: bounds.maxY },
  ]
}

export function pointsBounds(points: readonly Point[]): Bounds | undefined {
  if (points.length === 0) return undefined
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  for (const point of points) {
    bounds.minX = Math.min(bounds.minX, point.x)
    bounds.minY = Math.min(bounds.minY, point.y)
    bounds.maxX = Math.max(bounds.maxX, point.x)
    bounds.maxY = Math.max(bounds.maxY, point.y)
  }
  return bounds
}
