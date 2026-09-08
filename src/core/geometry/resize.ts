import type { Point } from '../model/geometry'
import type { KeyGeometrySnapshot } from './selection'
import { localToWorld, worldToLocal } from './transform'

export type ResizeHandle =
  | 'top-left' | 'top' | 'top-right' | 'right'
  | 'bottom-right' | 'bottom' | 'bottom-left' | 'left'

export type ResizePreviewResult =
  | { valid: true; geometry: KeyGeometrySnapshot }
  | { valid: false }

/**
 * Resize only Primary, from valid gesture-start geometry and the current World pointer.
 * The opposite Primary edge/corner stays fixed. Secondary keeps its local attributes
 * (so its World position follows the new origin for left/top resize).
 * No clamping, snapping, previous preview, or display-state fallback is applied.
 */
export function resizePrimary(
  start: KeyGeometrySnapshot, handle: ResizeHandle, pointerCurrent: Point,
): ResizePreviewResult {
  if (!Number.isFinite(pointerCurrent.x) || !Number.isFinite(pointerCurrent.y)) return { valid: false }
  const local = worldToLocal(pointerCurrent, start.position, start.rotation)
  if (!Number.isFinite(local.x) || !Number.isFinite(local.y)) return { valid: false }

  const left = handle.includes('left') ? local.x : 0
  const top = handle.includes('top') ? local.y : 0
  const right = handle.includes('right') ? local.x : start.shape.primary.width
  const bottom = handle.includes('bottom') ? local.y : start.shape.primary.height
  const width = right - left
  const height = bottom - top
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return { valid: false }

  const position = localToWorld({ x: left, y: top }, start.position, start.rotation)
  if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) return { valid: false }
  return {
    valid: true,
    geometry: { ...start, position, shape: { ...start.shape, primary: { width, height } } },
  }
}
