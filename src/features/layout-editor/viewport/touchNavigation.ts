import type { Point } from '../../../core/model/geometry'
import { MIN_PINCH_START_DISTANCE_PX, calculatePinchViewport } from '../../../core/viewport/pinch'
import type { ViewportSizePx, ViewportState } from '../../../core/viewport/types'
import { panViewport } from '../../../core/viewport/viewport'
import type {
  TouchNavigationCancelReason,
  TouchNavigationPointer,
  TouchNavigationStartResult,
  ViewportTouchNavigationController,
} from '../pointer/ownership'
import type { ViewportInteractionState } from './interactions'
import { clientPointToViewport } from './svgCoordinates'

interface Options {
  readonly svg: SVGSVGElement
  readonly getState: () => ViewportState
  readonly getSize: () => ViewportSizePx
  readonly setState: (state: ViewportState) => void
  readonly setInteraction: (interaction: ViewportInteractionState) => void
}

interface PinchSegment {
  readonly kind: 'pinch'
  readonly pointerIds: readonly [number, number]
  readonly startViewport: ViewportState
  readonly size: ViewportSizePx
  readonly startPointerA: Point
  readonly startPointerB: Point
}

interface PanSegment {
  readonly kind: 'pan'
  readonly pointerId: number
  readonly startViewport: ViewportState
  readonly size: ViewportSizePx
  readonly startPointer: Point
}

interface TouchSession {
  readonly startViewport: ViewportState
  everActive: boolean
  segment?: PinchSegment | PanSegment
}

const copyState = (state: ViewportState): ViewportState => ({
  centerWorld: { ...state.centerWorld },
  pixelsPerU: state.pixelsPerU,
})
const copySize = (size: ViewportSizePx): ViewportSizePx => ({ ...size })
const sameSize = (a: ViewportSizePx, b: ViewportSizePx) => a.width === b.width && a.height === b.height
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)

/** Viewport-only half of touch navigation. Pointer registry and event ownership stay in the Coordinator. */
export function createViewportTouchNavigationController(options: Options): ViewportTouchNavigationController {
  let session: TouchSession | undefined

  const beginPending = () => {
    session ??= { startViewport: copyState(options.getState()), everActive: false }
    session.segment = undefined
    options.setInteraction({ kind: 'touch-navigation-pending' })
  }

  const localPoint = (pointer: TouchNavigationPointer, size: ViewportSizePx) =>
    clientPointToViewport(options.svg, pointer.current, size)

  const tryStartPinch = (a: TouchNavigationPointer, b: TouchNavigationPointer,
    capture: (pointerIds: readonly number[]) => boolean): TouchNavigationStartResult => {
    beginPending()
    const currentSession = session!
    const size = copySize(options.getSize())
    const startPointerA = localPoint(a, size)
    const startPointerB = localPoint(b, size)
    if (!startPointerA || !startPointerB) return currentSession.everActive ? 'cancel' : 'pending'
    if (distance(startPointerA, startPointerB) < MIN_PINCH_START_DISTANCE_PX) return 'pending'
    const startViewport = copyState(options.getState())
    const initial = calculatePinchViewport({ startViewport, viewportSize: size,
      startPointerA, startPointerB, currentPointerA: startPointerA, currentPointerB: startPointerB })
    if (!initial || !capture([a.pointerId, b.pointerId])) return 'cancel'
    currentSession.everActive = true
    currentSession.segment = { kind: 'pinch', pointerIds: [a.pointerId, b.pointerId],
      startViewport, size, startPointerA, startPointerB }
    options.setState(initial)
    options.setInteraction({ kind: 'touch-pinch', pointerIds: [a.pointerId, b.pointerId] })
    return 'active'
  }

  const updatePinch = (a: TouchNavigationPointer, b: TouchNavigationPointer) => {
    const segment = session?.segment
    if (!segment || segment.kind !== 'pinch' || segment.pointerIds[0] !== a.pointerId
      || segment.pointerIds[1] !== b.pointerId || !sameSize(segment.size, options.getSize())) return false
    const currentPointerA = localPoint(a, segment.size)
    const currentPointerB = localPoint(b, segment.size)
    if (!currentPointerA || !currentPointerB) return false
    const next = calculatePinchViewport({ startViewport: segment.startViewport, viewportSize: segment.size,
      startPointerA: segment.startPointerA, startPointerB: segment.startPointerB,
      currentPointerA, currentPointerB })
    if (!next) return false
    options.setState(next)
    return true
  }

  const continueAsPan = (pointer: TouchNavigationPointer,
    capture: (pointerIds: readonly number[]) => boolean) => {
    if (!session?.everActive) return false
    const size = copySize(options.getSize())
    const startPointer = localPoint(pointer, size)
    if (!startPointer || !capture([pointer.pointerId])) return false
    session.segment = { kind: 'pan', pointerId: pointer.pointerId,
      startViewport: copyState(options.getState()), size, startPointer }
    options.setInteraction({ kind: 'touch-pan', pointerId: pointer.pointerId })
    return true
  }

  /** One-finger pan with the "Move view" tool: a session that is active from its first touch. */
  const startPan = (pointer: TouchNavigationPointer,
    capture: (pointerIds: readonly number[]) => boolean) => {
    beginPending()
    session!.everActive = true
    return continueAsPan(pointer, capture)
  }

  const updatePan = (pointer: TouchNavigationPointer) => {
    const segment = session?.segment
    if (!segment || segment.kind !== 'pan' || segment.pointerId !== pointer.pointerId
      || !sameSize(segment.size, options.getSize())) return false
    const current = localPoint(pointer, segment.size)
    if (!current) return false
    options.setState(panViewport(segment.startViewport, {
      x: current.x - segment.startPointer.x,
      y: current.y - segment.startPointer.y,
    }))
    return true
  }

  const complete = () => {
    session = undefined
    options.setInteraction({ kind: 'idle' })
  }
  const cancel = (reason: TouchNavigationCancelReason) => {
    void reason
    const startViewport = session?.startViewport
    session = undefined
    if (startViewport) options.setState(copyState(startViewport))
    options.setInteraction({ kind: 'idle' })
  }

  return {
    beginPending,
    tryStartPinch,
    updatePinch,
    continueAsPan,
    startPan,
    updatePan,
    complete,
    cancel,
    getDriverPointerIds: () => {
      const segment = session?.segment
      return segment?.kind === 'pinch' ? segment.pointerIds : segment?.kind === 'pan' ? [segment.pointerId] : []
    },
    hasActiveSession: () => !!session?.everActive,
  }
}
