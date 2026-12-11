import type { Point } from '../../../core/model/geometry'
import type { CancelablePointerInteractionController } from './cancelReason'
import { isDescendantCaptureTransferLoss } from './cancelReason'

export type PointerOwner =
  | { readonly kind: 'idle' }
  | { readonly kind: 'placement' }
  | { readonly kind: 'viewport-mouse-pan'; readonly pointerId: number }
  | { readonly kind: 'touch-navigation-pending' }
  | { readonly kind: 'viewport-touch-navigation' }
  | { readonly kind: 'move'; readonly pointerId: number }
  | { readonly kind: 'marquee'; readonly pointerId: number }
  | { readonly kind: 'control'; readonly pointerId: number }

export interface CanvasTouchPointer {
  readonly pointerId: number
  readonly startSurface: 'canvas'
  readonly start: Point
  readonly current: Point
}

export interface TouchNavigationPointer {
  readonly pointerId: number
  readonly current: Point
}

export type TouchNavigationStartResult = 'active' | 'pending' | 'cancel'
export type TouchNavigationCancelReason =
  | 'pointer-cancel'
  | 'lost-capture'
  | 'window-blur'
  | 'session-replace'
  | 'detach'
  | 'capture-failure'
  | 'coordinate-failure'
  | 'calculation-failure'
  | 'viewport-resize'

export interface ViewportTouchNavigationController {
  readonly beginPending: () => void
  readonly tryStartPinch: (a: TouchNavigationPointer, b: TouchNavigationPointer,
    capture: (pointerIds: readonly number[]) => boolean) => TouchNavigationStartResult
  readonly updatePinch: (a: TouchNavigationPointer, b: TouchNavigationPointer) => boolean
  readonly continueAsPan: (pointer: TouchNavigationPointer,
    capture: (pointerIds: readonly number[]) => boolean) => boolean
  /** Starts a one-finger pan for the "Move view" tool. */
  readonly startPan?: (pointer: TouchNavigationPointer,
    capture: (pointerIds: readonly number[]) => boolean) => boolean
  readonly updatePan: (pointer: TouchNavigationPointer) => boolean
  readonly complete: () => void
  readonly cancel: (reason: TouchNavigationCancelReason) => void
  readonly getDriverPointerIds: () => readonly number[]
  readonly hasActiveSession: () => boolean
}

export interface PointerOwnershipState {
  readonly owner: PointerOwner
  readonly touches: readonly CanvasTouchPointer[]
  readonly driverPointerIds: readonly number[]
}

export interface PointerOwnershipBindings {
  readonly isPlacementActive: () => boolean
  readonly getMoveController: () => CancelablePointerInteractionController | undefined
  readonly getControlController: () => CancelablePointerInteractionController | undefined
  readonly getTouchNavigationController: () => ViewportTouchNavigationController | undefined
  /** The "Move view" tool: one finger pans the view instead of selecting or moving keys. */
  readonly isPanToolActive?: () => boolean
  readonly onStateChange?: (state: PointerOwnershipState) => void
}

type ClaimablePointerOwner = Exclude<PointerOwner['kind'],
  'idle' | 'touch-navigation-pending' | 'viewport-touch-navigation'>

export interface PointerOwnershipController {
  readonly claim: (kind: ClaimablePointerOwner, pointerId?: number) => boolean
  readonly release: (kind: ClaimablePointerOwner, pointerId?: number) => void
  readonly canStartDocumentPointer: (pointerId: number, pointerType: string) => boolean
  readonly getState: () => PointerOwnershipState
  readonly cancelTouchNavigation: (reason: TouchNavigationCancelReason) => void
  readonly clear: () => void
  readonly detach: () => void
}

const IDLE: PointerOwner = Object.freeze({ kind: 'idle' })
const TOUCH_PENDING: PointerOwner = Object.freeze({ kind: 'touch-navigation-pending' })
const TOUCH_ACTIVE: PointerOwner = Object.freeze({ kind: 'viewport-touch-navigation' })

function copyPoint(event: PointerEvent): Point {
  return Object.freeze({ x: event.clientX, y: event.clientY })
}

/** Editor-local arbitration only. It never mutates the document or history. */
export function attachPointerOwnershipCoordinator(svg: SVGSVGElement, keyboard: Window,
  bindings: PointerOwnershipBindings): PointerOwnershipController {
  const touches = new Map<number, CanvasTouchPointer>()
  const capturedPointerIds = new Set<number>()
  const expectedLostCapture = new Set<number>()
  let owner: PointerOwner = IDLE
  let activePair: readonly [number, number] | undefined
  let activePanPointerId: number | undefined
  let navigationSuppressed = false
  let detached = false

  const expectLostCapture = (pointerId: number) => {
    expectedLostCapture.add(pointerId)
  }

  const touchController = () => bindings.getTouchNavigationController()
  const driverPointerIds = () => touchController()?.getDriverPointerIds() ?? []
  const snapshot = (): PointerOwnershipState => Object.freeze({
    owner,
    touches: Object.freeze([...touches.values()].map(pointer => Object.freeze({
      ...pointer, start: Object.freeze({ ...pointer.start }), current: Object.freeze({ ...pointer.current }),
    }))),
    driverPointerIds: Object.freeze([...driverPointerIds()]),
  })
  const publish = () => { if (!detached) bindings.onStateChange?.(snapshot()) }
  const setOwner = (next: PointerOwner) => {
    if (owner.kind === next.kind
      && (!('pointerId' in owner) || !('pointerId' in next) || owner.pointerId === next.pointerId)) return
    owner = next
    publish()
  }
  const consume = (event: Event) => {
    if (event.cancelable) event.preventDefault()
    event.stopImmediatePropagation()
  }
  const updatePointer = (event: PointerEvent) => {
    const current = touches.get(event.pointerId)
    if (!current) return undefined
    const next = Object.freeze({ ...current, current: copyPoint(event) })
    touches.set(event.pointerId, next)
    return next
  }
  const oldestPair = (): readonly [CanvasTouchPointer, CanvasTouchPointer] | undefined => {
    const values = [...touches.values()]
    return values.length >= 2 ? [values[0], values[1]] : undefined
  }
  const hasCapture = (pointerId: number) => {
    try { return typeof svg.hasPointerCapture === 'function' && svg.hasPointerCapture(pointerId) } catch { return false }
  }
  const releaseCaptures = () => {
    for (const pointerId of capturedPointerIds) {
      try {
        if (hasCapture(pointerId)) {
          expectLostCapture(pointerId)
          svg.releasePointerCapture(pointerId)
        }
      } catch { /* Pointer already ended. */ }
    }
    capturedPointerIds.clear()
  }
  const captureDrivers = (pointerIds: readonly number[]) => {
    try {
      for (const pointerId of pointerIds) {
        if (!touches.has(pointerId)) return false
        svg.setPointerCapture(pointerId)
        capturedPointerIds.add(pointerId)
      }
      return true
    } catch {
      releaseCaptures()
      return false
    }
  }
  const clearNavigationRuntime = () => {
    activePair = undefined
    activePanPointerId = undefined
  }
  const finishNavigation = () => {
    touchController()?.complete()
    releaseCaptures()
    clearNavigationRuntime()
    navigationSuppressed = false
    setOwner(IDLE)
  }
  const cancelTouchNavigation = (reason: TouchNavigationCancelReason) => {
    if (owner.kind !== 'touch-navigation-pending' && owner.kind !== 'viewport-touch-navigation') return
    touchController()?.cancel(reason)
    releaseCaptures()
    touches.clear()
    expectedLostCapture.clear()
    clearNavigationRuntime()
    navigationSuppressed = false
    owner = IDLE
    publish()
  }
  const startPair = () => {
    const pair = oldestPair()
    const controller = touchController()
    if (!pair || !controller) return
    const result = controller.tryStartPinch(pair[0], pair[1], captureDrivers)
    if (result === 'cancel') {
      cancelTouchNavigation('capture-failure')
      return
    }
    if (result === 'pending') {
      activePair = undefined
      activePanPointerId = undefined
      setOwner(TOUCH_PENDING)
      publish()
      return
    }
    activePair = [pair[0].pointerId, pair[1].pointerId]
    activePanPointerId = undefined
    setOwner(TOUCH_ACTIVE)
    publish()
  }
  const continuePan = () => {
    const pointer = touches.values().next().value as CanvasTouchPointer | undefined
    const controller = touchController()
    if (!pointer || !controller || !controller.continueAsPan(pointer, captureDrivers)) {
      cancelTouchNavigation('coordinate-failure')
      return
    }
    activePair = undefined
    activePanPointerId = pointer.pointerId
    setOwner(TOUCH_ACTIVE)
    publish()
  }
  const settleNavigationAfterRemoval = () => {
    const controller = touchController()
    if (touches.size >= 2) startPair()
    else if (touches.size === 1 && controller?.hasActiveSession()) continuePan()
    else if (touches.size === 0) finishNavigation()
    else {
      setOwner(TOUCH_PENDING)
      publish()
    }
  }
  const settleOwner = () => {
    if (touches.size === 0) navigationSuppressed = false
    if (owner.kind === 'touch-navigation-pending' || owner.kind === 'viewport-touch-navigation') {
      if (touches.size === 0) finishNavigation()
      return
    }
    setOwner(bindings.isPlacementActive() ? Object.freeze({ kind: 'placement' }) : IDLE)
  }
  const cancelDocumentInteraction = () => {
    if ('pointerId' in owner && hasCapture(owner.pointerId)) expectLostCapture(owner.pointerId)
    bindings.getControlController()?.cancel('navigation-preempt')
    bindings.getMoveController()?.cancel('navigation-preempt')
  }
  const beginTouchNavigation = (event: PointerEvent) => {
    if (navigationSuppressed) return
    if (bindings.isPlacementActive() || owner.kind === 'placement' || owner.kind === 'viewport-mouse-pan') {
      navigationSuppressed = true
      if (bindings.isPlacementActive()) setOwner(Object.freeze({ kind: 'placement' }))
      return
    }
    if (owner.kind === 'viewport-touch-navigation') {
      if (activePanPointerId !== undefined) startPair()
      consume(event)
      return
    }
    if (owner.kind === 'touch-navigation-pending') {
      startPair()
      consume(event)
      return
    }
    cancelDocumentInteraction()
    const controller = touchController()
    if (!controller) return
    controller.beginPending()
    setOwner(TOUCH_PENDING)
    startPair()
    consume(event)
  }
  const startToolPan = (event: PointerEvent) => {
    const controller = touchController()
    const pointer = touches.get(event.pointerId)
    if (!controller?.startPan || !pointer) return
    if (!controller.startPan(pointer, captureDrivers)) {
      controller.cancel('capture-failure')
      releaseCaptures()
      return
    }
    activePair = undefined
    activePanPointerId = pointer.pointerId
    setOwner(TOUCH_ACTIVE)
    publish()
    consume(event)
  }
  const down = (event: PointerEvent) => {
    const target = event.target
    if (event.pointerType !== 'touch' || !(target === svg || (target instanceof Node && svg.contains(target)))) return
    expectedLostCapture.delete(event.pointerId)
    const point = copyPoint(event)
    if (!touches.has(event.pointerId)) {
      touches.set(event.pointerId, Object.freeze({ pointerId: event.pointerId, startSurface: 'canvas',
        start: point, current: point }))
    } else updatePointer(event)
    publish()
    if (touches.size >= 2) beginTouchNavigation(event)
    else if (owner.kind === 'touch-navigation-pending' || owner.kind === 'viewport-touch-navigation') consume(event)
    else if (owner.kind === 'idle' && !navigationSuppressed && !bindings.isPlacementActive()
      && bindings.isPanToolActive?.()) startToolPan(event)
  }
  const move = (event: PointerEvent) => {
    expectedLostCapture.delete(event.pointerId)
    if (!updatePointer(event)) return
    publish()
    if (owner.kind === 'touch-navigation-pending') {
      if (touches.size >= 2) startPair()
      consume(event)
      return
    }
    if (owner.kind !== 'viewport-touch-navigation') return
    const controller = touchController()
    let valid = true
    if (activePair?.includes(event.pointerId)) {
      const a = touches.get(activePair[0]); const b = touches.get(activePair[1])
      valid = !!a && !!b && !!controller?.updatePinch(a, b)
    } else if (activePanPointerId === event.pointerId) {
      const pointer = touches.get(event.pointerId)
      valid = !!pointer && !!controller?.updatePan(pointer)
    }
    if (!valid) cancelTouchNavigation('calculation-failure')
    consume(event)
  }
  const normalUp = (event: PointerEvent) => {
    expectedLostCapture.delete(event.pointerId)
    if (!touches.has(event.pointerId)) return
    updatePointer(event)
    const navigationOwned = owner.kind === 'touch-navigation-pending' || owner.kind === 'viewport-touch-navigation'
    if (!navigationOwned) {
      touches.delete(event.pointerId)
      publish()
      settleOwner()
      return
    }
    const controller = touchController()
    const wasPairDriver = !!activePair?.includes(event.pointerId)
    const wasPanDriver = activePanPointerId === event.pointerId
    if (wasPairDriver && activePair) {
      const a = touches.get(activePair[0]); const b = touches.get(activePair[1])
      if (!a || !b || !controller?.updatePinch(a, b)) {
        cancelTouchNavigation('calculation-failure')
        consume(event)
        return
      }
    } else if (wasPanDriver) {
      const pointer = touches.get(event.pointerId)
      if (!pointer || !controller?.updatePan(pointer)) {
        cancelTouchNavigation('calculation-failure')
        consume(event)
        return
      }
    }
    if (capturedPointerIds.delete(event.pointerId)) expectLostCapture(event.pointerId)
    touches.delete(event.pointerId)
    if (wasPairDriver || wasPanDriver || owner.kind === 'touch-navigation-pending') {
      clearNavigationRuntime()
      settleNavigationAfterRemoval()
    }
    publish()
    consume(event)
  }
  const cancelled = (event: PointerEvent, reason: 'pointer-cancel' | 'lost-capture') => {
    if (!touches.has(event.pointerId)) return
    const navigationOwned = owner.kind === 'touch-navigation-pending' || owner.kind === 'viewport-touch-navigation'
    const driver = driverPointerIds().includes(event.pointerId)
    if (navigationOwned && driver) {
      cancelTouchNavigation(reason)
      consume(event)
      return
    }
    touches.delete(event.pointerId)
    capturedPointerIds.delete(event.pointerId)
    if (navigationOwned) {
      if (owner.kind === 'touch-navigation-pending') settleNavigationAfterRemoval()
      else publish()
      consume(event)
    } else {
      publish()
      settleOwner()
    }
  }
  const pointerCancel = (event: PointerEvent) => {
    expectedLostCapture.delete(event.pointerId)
    cancelled(event, 'pointer-cancel')
  }
  const lostCapture = (event: PointerEvent) => {
    if (isDescendantCaptureTransferLoss(event, svg)) {
      consume(event)
      return
    }
    if (expectedLostCapture.delete(event.pointerId)) {
      if (owner.kind === 'touch-navigation-pending' || owner.kind === 'viewport-touch-navigation') consume(event)
      return
    }
    cancelled(event, 'lost-capture')
  }
  const clear = (reason: TouchNavigationCancelReason = 'session-replace') => {
    const hadState = touches.size > 0 || owner.kind !== 'idle'
    if (owner.kind === 'touch-navigation-pending' || owner.kind === 'viewport-touch-navigation') {
      touchController()?.cancel(reason)
    }
    releaseCaptures()
    touches.clear()
    expectedLostCapture.clear()
    clearNavigationRuntime()
    navigationSuppressed = false
    owner = IDLE
    if (hadState) publish()
  }
  const claim: PointerOwnershipController['claim'] = (kind, pointerId) => {
    if (detached || owner.kind === 'touch-navigation-pending' || owner.kind === 'viewport-touch-navigation') return false
    if (kind === 'viewport-mouse-pan') {
      if (pointerId === undefined || (owner.kind !== 'idle' && owner.kind !== 'viewport-mouse-pan')) return false
      setOwner(Object.freeze({ kind, pointerId }))
      return true
    }
    if (kind === 'placement') {
      if (owner.kind !== 'idle' && owner.kind !== 'placement') return false
      setOwner(Object.freeze({ kind }))
      return true
    }
    if (pointerId === undefined || (owner.kind !== 'idle' && owner.kind !== kind)) return false
    setOwner(Object.freeze({ kind, pointerId }) as PointerOwner)
    return true
  }
  const release: PointerOwnershipController['release'] = (kind, pointerId) => {
    if (owner.kind !== kind) return
    if ('pointerId' in owner && pointerId !== undefined && owner.pointerId !== pointerId) return
    settleOwner()
  }
  const canStartDocumentPointer: PointerOwnershipController['canStartDocumentPointer'] = (pointerId, pointerType) => {
    if (detached || owner.kind !== 'idle') return false
    if (pointerType !== 'touch') return true
    return !navigationSuppressed && touches.size === 1 && touches.has(pointerId)
  }
  const blur = () => clear('window-blur')

  keyboard.addEventListener('pointerdown', down, true)
  keyboard.addEventListener('pointermove', move, true)
  keyboard.addEventListener('pointerup', normalUp, true)
  keyboard.addEventListener('pointercancel', pointerCancel, true)
  keyboard.addEventListener('lostpointercapture', lostCapture, true)
  keyboard.addEventListener('blur', blur)
  return {
    claim, release, canStartDocumentPointer, getState: snapshot, cancelTouchNavigation,
    clear: () => clear('session-replace'),
    detach: () => {
      keyboard.removeEventListener('pointerdown', down, true)
      keyboard.removeEventListener('pointermove', move, true)
      keyboard.removeEventListener('pointerup', normalUp, true)
      keyboard.removeEventListener('pointercancel', pointerCancel, true)
      keyboard.removeEventListener('lostpointercapture', lostCapture, true)
      keyboard.removeEventListener('blur', blur)
      clear('detach')
      detached = true
    },
  }
}
