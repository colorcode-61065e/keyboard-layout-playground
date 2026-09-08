import type { Point } from '../model/geometry'
import { addPoints, rotatePoint, subtractPoints } from './point'

export function localToWorld(local: Point, position: Point, rotation: number): Point {
  return addPoints(position, rotatePoint(local, rotation))
}

export function worldToLocal(world: Point, position: Point, rotation: number): Point {
  return rotatePoint(subtractPoints(world, position), -rotation)
}
