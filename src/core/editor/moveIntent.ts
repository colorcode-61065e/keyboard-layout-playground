import type { Point } from '../model/geometry'

export const MOVE_DRAG_THRESHOLD_PX = Object.freeze({ mouse: 4, pen: 4, touch: 8 })

export function moveDragThresholdPx(pointerType: string): number {
  return pointerType === 'touch' ? MOVE_DRAG_THRESHOLD_PX.touch
    : pointerType === 'pen' ? MOVE_DRAG_THRESHOLD_PX.pen
      : MOVE_DRAG_THRESHOLD_PX.mouse
}

export function dragDistancePx(start: Point, current: Point): number {
  return Math.hypot(current.x - start.x, current.y - start.y)
}

/** A gesture becomes a drag once it reaches the device's screen-pixel threshold. */
export function hasReachedMoveThreshold(start: Point, current: Point, pointerType: string): boolean {
  const distance = dragDistancePx(start, current)
  return Number.isFinite(distance) && distance >= moveDragThresholdPx(pointerType)
}
