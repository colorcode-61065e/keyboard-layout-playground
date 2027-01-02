import type { Circle, KeyShape, Point } from '../model/geometry'
import { GEOMETRY_EPSILON } from './angle'
import { boundsMidpoint, containsPoint } from './rect'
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

interface ItemShape { readonly shape: KeyShape; readonly circle?: Readonly<Circle> }

/** The smallest rectangle that holds the footprint and its circle: on each axis, the larger of the two. */
function roundFrame({ primary }: KeyShape, { diameter }: Circle): Bounds {
  const x = Math.min(0, (primary.width - diameter) / 2), y = Math.min(0, (primary.height - diameter) / 2)
  return { minX: x, minY: y, maxX: primary.width - x, maxY: primary.height - y }
}

/** The rectangles that selection, groups, cases and the whole layout measure, in Local coordinates. */
export function itemRectangles({ shape, circle }: ItemShape): Bounds[] {
  return circle ? [roundFrame(shape, circle)] : shapeRectangles(shape)
}

export function localItemBounds(item: ItemShape): Bounds {
  return item.circle ? roundFrame(item.shape, item.circle) : localShapeBounds(item.shape)
}

/** A round part is hit on its footprint or its circle, not in the empty corners of its frame. */
export function hitTestWorldItem(item: ItemShape, world: Point, position: Point, rotation: number): boolean {
  const local = worldToLocal(world, position, rotation)
  if (hitTestLocalShape(item.shape, local)) return true
  if (!item.circle) return false
  const centre = boundsMidpoint(localShapeBounds(item.shape))
  return Math.hypot(local.x - centre.x, local.y - centre.y) <= item.circle.diameter / 2 + GEOMETRY_EPSILON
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
