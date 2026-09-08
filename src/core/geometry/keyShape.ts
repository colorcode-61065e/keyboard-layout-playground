import type { KeyShape, Point } from '../model/geometry'
import { containsPoint } from './rect'
import type { Bounds } from './rect'
import { worldToLocal } from './transform'

/** Requires a valid model shape: positive finite sizes and finite offsets. */
export function shapeRectangles(shape: KeyShape): Bounds[] {
  const primary = { minX: 0, minY: 0, maxX: shape.primary.width, maxY: shape.primary.height }
  const secondary = shape.secondary
  return secondary ? [primary, {
    minX: secondary.offsetX,
    minY: secondary.offsetY,
    maxX: secondary.offsetX + secondary.width,
    maxY: secondary.offsetY + secondary.height,
  }] : [primary]
}

export function localShapeBounds(shape: KeyShape): Bounds {
  const rectangles = shapeRectangles(shape)
  return {
    minX: Math.min(...rectangles.map(rect => rect.minX)),
    minY: Math.min(...rectangles.map(rect => rect.minY)),
    maxX: Math.max(...rectangles.map(rect => rect.maxX)),
    maxY: Math.max(...rectangles.map(rect => rect.maxY)),
  }
}

export function hitTestLocalShape(shape: KeyShape, local: Point): boolean {
  return shapeRectangles(shape).some(rect => containsPoint(rect, local))
}

export function hitTestWorldShape(shape: KeyShape, world: Point, position: Point, rotation: number): boolean {
  return hitTestLocalShape(shape, worldToLocal(world, position, rotation))
}
