import type { Point } from '../model/geometry'
import type { ViewportSizePx, ViewportState } from './types'
import { clampPixelsPerU } from './viewport'

export const EDGE_AUTO_PAN_TOKENS = Object.freeze({
  activationZonePx: 48,
  maximumSpeedPxPerSecond: 480,
  maximumFrameDeltaMs: 50,
})

function finitePositive(value: number): boolean {
  return Number.isFinite(value) && value > 0
}

function axisVelocity(position: number, length: number, zone: number, maximum: number): number {
  if (![position, length, zone, maximum].every(Number.isFinite)
    || length <= 0 || zone <= 0 || maximum < 0) return 0
  const effectiveZone = Math.min(zone, length / 2)
  if (effectiveZone <= 0) return 0
  if (position < effectiveZone) return -maximum * Math.min(1, (effectiveZone - position) / effectiveZone)
  if (position > length - effectiveZone) {
    return maximum * Math.min(1, (position - (length - effectiveZone)) / effectiveZone)
  }
  return 0
}

/**
 * Returns viewport-center velocity in CSS px/s. Negative x/y reveal World content
 * to the left/up; positive x/y reveal World content to the right/down.
 */
export function calculateEdgeAutoPanVelocity(
  pointerViewportPx: Point,
  viewportSizePx: ViewportSizePx,
  activationZonePx = EDGE_AUTO_PAN_TOKENS.activationZonePx,
  maximumSpeedPxPerSecond = EDGE_AUTO_PAN_TOKENS.maximumSpeedPxPerSecond,
): Point {
  if (![pointerViewportPx.x, pointerViewportPx.y, viewportSizePx.width, viewportSizePx.height,
    activationZonePx, maximumSpeedPxPerSecond].every(Number.isFinite)
    || !finitePositive(viewportSizePx.width) || !finitePositive(viewportSizePx.height)
    || !finitePositive(activationZonePx) || maximumSpeedPxPerSecond < 0) return { x: 0, y: 0 }
  let x = axisVelocity(pointerViewportPx.x, viewportSizePx.width, activationZonePx, maximumSpeedPxPerSecond)
  let y = axisVelocity(pointerViewportPx.y, viewportSizePx.height, activationZonePx, maximumSpeedPxPerSecond)
  const magnitude = Math.hypot(x, y)
  if (magnitude > maximumSpeedPxPerSecond && magnitude > 0) {
    const scale = maximumSpeedPxPerSecond / magnitude
    x *= scale
    y *= scale
  }
  return { x: Object.is(x, -0) ? 0 : x, y: Object.is(y, -0) ? 0 : y }
}

/** Advances centerWorld directly; panViewport's screen-drag sign is intentionally not exposed. */
export function advanceViewportForEdgeAutoPan(
  state: ViewportState,
  velocityPxPerSecond: Point,
  deltaTimeMs: number,
): ViewportState {
  if (![state.centerWorld.x, state.centerWorld.y, state.pixelsPerU,
    velocityPxPerSecond.x, velocityPxPerSecond.y, deltaTimeMs].every(Number.isFinite)
    || deltaTimeMs <= 0) return state
  const pixelsPerU = clampPixelsPerU(state.pixelsPerU)
  const seconds = deltaTimeMs / 1000
  return {
    centerWorld: {
      x: state.centerWorld.x + velocityPxPerSecond.x * seconds / pixelsPerU,
      y: state.centerWorld.y + velocityPxPerSecond.y * seconds / pixelsPerU,
    },
    pixelsPerU,
  }
}
