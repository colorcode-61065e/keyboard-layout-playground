import type { Point } from '../model/geometry'
import { boundsMidpoint, type Bounds } from '../geometry/rect'
import { VIEWPORT_TOKENS as T } from './tokens'
import type { ViewBox, ViewportSizePx, ViewportState } from './types'

export function clampPixelsPerU(value: number): number {
  if (Number.isNaN(value)) return T.defaultPixelsPerU
  return Math.min(T.maxPixelsPerU, Math.max(T.minPixelsPerU, value))
}
export function createDefaultViewport(): ViewportState {
  return { centerWorld: { x: 0, y: 0 }, pixelsPerU: T.defaultPixelsPerU }
}
export function deriveViewBox(state: ViewportState, size: ViewportSizePx): ViewBox {
  const scale = clampPixelsPerU(state.pixelsPerU)
  const width = size.width / scale
  const height = size.height / scale
  return { x: state.centerWorld.x - width / 2, y: state.centerWorld.y - height / 2, width, height }
}
/** Coordinates relative to the viewport content box, in CSS px (not client px). */
export function viewportPointToWorld(state: ViewportState, size: ViewportSizePx, point: Point): Point {
  const box = deriveViewBox(state, size)
  const scale = clampPixelsPerU(state.pixelsPerU)
  return { x: box.x + point.x / scale, y: box.y + point.y / scale }
}
export function worldPointToViewport(state: ViewportState, size: ViewportSizePx, point: Point): Point {
  const box = deriveViewBox(state, size)
  const scale = clampPixelsPerU(state.pixelsPerU)
  return { x: (point.x - box.x) * scale, y: (point.y - box.y) * scale }
}
/** Always pass the pointerdown snapshot and total CSS-pixel displacement. */
export function panViewport(start: ViewportState, deltaPx: Point): ViewportState {
  const scale = clampPixelsPerU(start.pixelsPerU)
  return { centerWorld: { x: start.centerWorld.x - deltaPx.x / scale,
    y: start.centerWorld.y - deltaPx.y / scale }, pixelsPerU: scale }
}
export function zoomViewportAtWorldPoint(state: ViewportState, requestedPixelsPerU: number, anchor: Point): ViewportState {
  const pixelsPerU = clampPixelsPerU(requestedPixelsPerU)
  const ratio = clampPixelsPerU(state.pixelsPerU) / pixelsPerU
  return { centerWorld: { x: anchor.x + (state.centerWorld.x - anchor.x) * ratio,
    y: anchor.y + (state.centerWorld.y - anchor.y) * ratio }, pixelsPerU }
}
export function fitViewportToBounds(bounds: Bounds | undefined, size: ViewportSizePx): ViewportState {
  if (!bounds) return createDefaultViewport()
  const width = bounds.maxX - bounds.minX
  const height = bounds.maxY - bounds.minY
  // A tiny viewport may not accommodate the requested padding at minimum zoom.
  const availableWidth = Math.max(0, size.width - 2 * T.fitPaddingPx)
  const availableHeight = Math.max(0, size.height - 2 * T.fitPaddingPx)
  return { centerWorld: boundsMidpoint(bounds), pixelsPerU: clampPixelsPerU(Math.min(
    T.fitMaxPixelsPerU, width > 0 ? availableWidth / width : T.fitMaxPixelsPerU,
    height > 0 ? availableHeight / height : T.fitMaxPixelsPerU)) }
}
/** Normalize wheel units and bound the exponent before exponentiation. */
export function wheelZoomPixelsPerU(current: number, deltaY: number, deltaMode: number, viewportHeight: number): number {
  if (!Number.isFinite(deltaY)) return clampPixelsPerU(current)
  const unit = deltaMode === 1 ? 16 : deltaMode === 2 ? viewportHeight : 1
  const steps = Math.max(-32, Math.min(32, -deltaY * unit / 100))
  return clampPixelsPerU(clampPixelsPerU(current) * T.zoomFactor ** steps)
}
