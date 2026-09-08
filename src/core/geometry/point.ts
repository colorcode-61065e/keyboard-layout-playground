import type { Point } from '../model/geometry'
import { almostEqual, degreesToRadians } from './angle'

export function addPoints(a: Point, b: Point): Point {
  return { x: a.x + b.x, y: a.y + b.y }
}

export function subtractPoints(a: Point, b: Point): Point {
  return { x: a.x - b.x, y: a.y - b.y }
}

export function pointsAlmostEqual(a: Point, b: Point, epsilon?: number): boolean {
  return almostEqual(a.x, b.x, epsilon) && almostEqual(a.y, b.y, epsilon)
}

/** Positive degrees rotate clockwise in the +y-down coordinate system. */
export function rotatePoint(point: Point, degrees: number): Point {
  const radians = degreesToRadians(degrees)
  const c = Math.cos(radians)
  const s = Math.sin(radians)
  return { x: point.x * c - point.y * s, y: point.x * s + point.y * c }
}
