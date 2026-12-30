import { hasReachedMoveThreshold } from '../../../core/editor/moveIntent'
import type { Point } from '../../../core/model/geometry'

export const TOUCH_PALETTE_DIRECTION_RATIO = 1.5
export const TOUCH_PLACEMENT_GAP_CSS_PX = 32
/** How long a finger rests on a set's card before it drags the set: shorter than the browser's own long press. */
export const TOUCH_SET_HOLD_MS = 400
export type TouchPaletteIntent = 'pending' | 'scroll' | 'drag'

/** Direction is fixed at pointerdown; diagonal ambiguity never eagerly becomes a drag. */
export function touchPaletteIntent(start: Point, current: Point, canvasDirection: -1 | 1): TouchPaletteIntent {
  if (!hasReachedMoveThreshold(start, current, 'touch')) return 'pending'
  const dx = Math.abs(current.x - start.x)
  const dy = current.y - start.y
  if (dx >= Math.abs(dy) * TOUCH_PALETTE_DIRECTION_RATIO) return 'scroll'
  if (dy * canvasDirection > 0 && Math.abs(dy) >= dx * TOUCH_PALETTE_DIRECTION_RATIO) return 'drag'
  return 'pending'
}

/** The transformed Primary height, not a zoom constant or device pixel ratio,
 * determines the screen-space gap above the finger. */
export function liftedTouchClientPoint(actual: Point, primaryHeight: number, yAxisClient: Point): Point | undefined {
  const heightCss = Math.hypot(yAxisClient.x, yAxisClient.y) * primaryHeight
  if (![actual.x, actual.y, primaryHeight, heightCss].every(Number.isFinite) || primaryHeight <= 0 || heightCss <= 0) return undefined
  const y = actual.y - heightCss / 2 - TOUCH_PLACEMENT_GAP_CSS_PX
  return Number.isFinite(y) ? { x: actual.x, y } : undefined
}
