import type { Point } from '../../../core/model/geometry'
import { advanceViewportForEdgeAutoPan, calculateEdgeAutoPanVelocity,
  EDGE_AUTO_PAN_TOKENS } from '../../../core/viewport/edgeAutoPan'
import type { ViewportSizePx, ViewportState } from '../../../core/viewport/types'

export interface LiveViewportBridge {
  readonly getState: () => ViewportState
  readonly getSize: () => ViewportSizePx
  readonly setState: (state: ViewportState) => void
  readonly clientToViewportLocal: (client: Point) => Point | undefined
  readonly clientToWorld: (client: Point) => Point | undefined
}

export interface EdgeAutoPanStatus {
  readonly active: boolean
  readonly velocity: Point
}

interface EdgeAutoPanDriverOptions {
  readonly viewport: LiveViewportBridge
  readonly onFrame: (pointerClient: Point) => void
  readonly onStatusChange?: (status: EdgeAutoPanStatus) => void
  readonly requestFrame?: (callback: FrameRequestCallback) => number
  readonly cancelFrame?: (id: number) => void
  readonly maximumFrameDeltaMs?: number
}

const STOPPED: EdgeAutoPanStatus = Object.freeze({ active: false, velocity: Object.freeze({ x: 0, y: 0 }) })

/** One active gesture owns one driver. Pointer events only update its actual client position. */
export function createEdgeAutoPanDriver(options: EdgeAutoPanDriverOptions) {
  const requestFrame = options.requestFrame ?? requestAnimationFrame
  const cancelFrame = options.cancelFrame ?? cancelAnimationFrame
  const maximumFrameDeltaMs = options.maximumFrameDeltaMs ?? EDGE_AUTO_PAN_TOKENS.maximumFrameDeltaMs
  let pointerClient: Point | undefined
  let frameId: number | undefined
  let previousTimestamp: number | undefined
  let status: EdgeAutoPanStatus = STOPPED

  const publish = (next: EdgeAutoPanStatus) => {
    if (status.active === next.active && status.velocity.x === next.velocity.x && status.velocity.y === next.velocity.y) return
    status = next
    options.onStatusChange?.(next)
  }
  const velocityAtPointer = () => {
    if (!pointerClient) return { x: 0, y: 0 }
    const local = options.viewport.clientToViewportLocal(pointerClient)
    return local ? calculateEdgeAutoPanVelocity(local, options.viewport.getSize()) : { x: 0, y: 0 }
  }
  const stop = () => {
    if (frameId !== undefined) cancelFrame(frameId)
    frameId = undefined
    previousTimestamp = undefined
    pointerClient = undefined
    publish(STOPPED)
  }
  const frame = (timestamp: number) => {
    frameId = undefined
    const velocity = velocityAtPointer()
    if (!pointerClient || (velocity.x === 0 && velocity.y === 0)) { stop(); return }
    publish({ active: true, velocity })
    if (previousTimestamp !== undefined && Number.isFinite(timestamp)) {
      const deltaTimeMs = Math.min(maximumFrameDeltaMs, Math.max(0, timestamp - previousTimestamp))
      if (deltaTimeMs > 0) {
        options.viewport.setState(advanceViewportForEdgeAutoPan(options.viewport.getState(), velocity, deltaTimeMs))
        options.onFrame(pointerClient)
      }
    }
    previousTimestamp = timestamp
    frameId = requestFrame(frame)
  }
  const updatePointer = (client: Point) => {
    pointerClient = { ...client }
    const velocity = velocityAtPointer()
    if (velocity.x === 0 && velocity.y === 0) { stop(); return }
    publish({ active: true, velocity })
    if (frameId === undefined) frameId = requestFrame(frame)
  }
  return {
    updatePointer,
    stop,
    getStatus: () => status,
    hasScheduledFrame: () => frameId !== undefined,
  }
}
