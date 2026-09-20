import type { Point } from '../model/geometry'
import type { ViewportSizePx, ViewportState } from './types'
import { clampPixelsPerU, viewportPointToWorld } from './viewport'

/** Below one CSS pixel, a start vector has no stable direction or scale. */
export const MIN_PINCH_START_DISTANCE_PX = 1

export interface PinchViewportInput {
  readonly startViewport: ViewportState
  readonly viewportSize: ViewportSizePx
  readonly startPointerA: Point
  readonly startPointerB: Point
  readonly currentPointerA: Point
  readonly currentPointerB: Point
  readonly minimumStartDistancePx?: number
}

const finitePoint = (point: Point) => Number.isFinite(point.x) && Number.isFinite(point.y)
const centroid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)
const cleanZero = (value: number) => Object.is(value, -0) ? 0 : value

/** Recomputes two-pointer pan + pinch from the immutable gesture-start snapshot. */
export function calculatePinchViewport(input: PinchViewportInput): ViewportState | undefined {
  const { startViewport, viewportSize, startPointerA, startPointerB, currentPointerA, currentPointerB } = input
  const minimum = input.minimumStartDistancePx ?? MIN_PINCH_START_DISTANCE_PX
  if (!finitePoint(startViewport.centerWorld) || !Number.isFinite(startViewport.pixelsPerU)
    || startViewport.pixelsPerU <= 0 || !Number.isFinite(viewportSize.width) || !Number.isFinite(viewportSize.height)
    || viewportSize.width <= 0 || viewportSize.height <= 0 || !finitePoint(startPointerA)
    || !finitePoint(startPointerB) || !finitePoint(currentPointerA) || !finitePoint(currentPointerB)
    || !Number.isFinite(minimum) || minimum <= 0) return undefined
  const startDistance = distance(startPointerA, startPointerB)
  const currentDistance = distance(currentPointerA, currentPointerB)
  if (!Number.isFinite(startDistance) || !Number.isFinite(currentDistance) || startDistance < minimum) return undefined
  if (startPointerA.x === currentPointerA.x && startPointerA.y === currentPointerA.y
    && startPointerB.x === currentPointerB.x && startPointerB.y === currentPointerB.y) {
    return { centerWorld: { x: cleanZero(startViewport.centerWorld.x), y: cleanZero(startViewport.centerWorld.y) },
      pixelsPerU: cleanZero(clampPixelsPerU(startViewport.pixelsPerU)) }
  }
  const startCentroid = centroid(startPointerA, startPointerB)
  const currentCentroid = centroid(currentPointerA, currentPointerB)
  const anchorWorld = viewportPointToWorld(startViewport, viewportSize, startCentroid)
  const pixelsPerU = clampPixelsPerU(startViewport.pixelsPerU * currentDistance / startDistance)
  const centerWorld = {
    x: anchorWorld.x + (viewportSize.width / 2 - currentCentroid.x) / pixelsPerU,
    y: anchorWorld.y + (viewportSize.height / 2 - currentCentroid.y) / pixelsPerU,
  }
  if (!finitePoint(centerWorld) || !Number.isFinite(pixelsPerU)) return undefined
  return { centerWorld: { x: cleanZero(centerWorld.x), y: cleanZero(centerWorld.y) },
    pixelsPerU: cleanZero(pixelsPerU) }
}
