import type { Point } from '../../../core/model/geometry'
import type { CancelablePointerInteractionController } from './cancelReason'

export type PointerOwner =
  | { readonly kind: 'idle' }
  | { readonly kind: 'placement' }
  | { readonly kind: 'viewport-mouse-pan'; readonly pointerId: number }
  | { readonly kind: 'touch-navigation-pending' }
  | { readonly kind: 'move'; readonly pointerId: number }
  | { readonly kind: 'marquee'; readonly pointerId: number }
  | { readonly kind: 'control'; readonly pointerId: number }

export interface CanvasTouchPointer {
  readonly pointerId: number
  readonly startSurface: 'canvas'
  readonly start: Point
  readonly current: Point
}

export interface PointerOwnershipState {
  readonly owner: PointerOwner
  readonly touches: readonly CanvasTouchPointer[]
}

export interface PointerOwnershipBindings {
  readonly isPlacementActive: () => boolean
  readonly getMoveController: () => CancelablePointerInteractionController | undefined
  readonly getControlController: () => CancelablePointerInteractionController | undefined
  readonly setTouchNavigationPending: (active: boolean) => void
  readonly onStateChange?: (state: PointerOwnershipState) => void
}

export interface PointerOwnershipController {
  readonly claim: (kind: Exclude<PointerOwner['kind'], 'idle' | 'touch-navigation-pending'>,
    pointerId?: number) => boolean
  readonly release: (kind: Exclude<PointerOwner['kind'], 'idle' | 'touch-navigation-pending'>,
    pointerId?: number) => void
  readonly getState: () => PointerOwnershipState
  readonly clear: () => void
  readonly detach: () => void
}

const IDLE: PointerOwner = Object.freeze({ kind: 'idle' })
const TOUCH_PENDING: PointerOwner = Object.freeze({ kind: 'touch-navigation-pending' })

function copyPoint(event: PointerEvent): Point {
  return Object.freeze({ x: event.clientX, y: event.clientY })
}

/** Editor-local arbitration only. It never mutates the document, history, or viewport. */
export function attachPointerOwnershipCoordinator(svg: SVGSVGElement, keyboard: Window,
  bindings: PointerOwnershipBindings): PointerOwnershipController {
  const touches = new Map<number, CanvasTouchPointer>()
  let owner: PointerOwner = IDLE
  let detached = false

  const snapshot = (): PointerOwnershipState => Object.freeze({
    owner,
    touches: Object.freeze([...touches.values()].map(pointer => Object.freeze({
      ...pointer, start: Object.freeze({ ...pointer.start }), current: Object.freeze({ ...pointer.current }),
    }))),
  })
  const publish = () => { if (!detached) bindings.onStateChange?.(snapshot()) }
  const setOwner = (next: PointerOwner) => {
    if (owner.kind === next.kind
      && (!('pointerId' in owner) || !('pointerId' in next) || owner.pointerId === next.pointerId)) return
    owner = next
    publish()
  }
  const settleOwner = () => {
    if (owner.kind === 'touch-navigation-pending') {
      if (touches.size === 0) {
        bindings.setTouchNavigationPending(false)
        setOwner(bindings.isPlacementActive() ? Object.freeze({ kind: 'placement' }) : IDLE)
      }
      return
    }
    setOwner(bindings.isPlacementActive() ? Object.freeze({ kind: 'placement' }) : IDLE)
  }
  const cancelDocumentInteraction = () => {
    // Clearing Control transients even when Move owns the pointer prevents a
    // stale hover/frozen frame from surviving the ownership transfer.
    bindings.getControlController()?.cancel('navigation-preempt')
    bindings.getMoveController()?.cancel('navigation-preempt')
  }
  const beginTouchNavigationPending = (event: PointerEvent) => {
    if (owner.kind === 'touch-navigation-pending' || bindings.isPlacementActive()) {
      if (bindings.isPlacementActive()) setOwner(Object.freeze({ kind: 'placement' }))
      return
    }
    cancelDocumentInteraction()
    bindings.setTouchNavigationPending(true)
    setOwner(TOUCH_PENDING)
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  const down = (event: PointerEvent) => {
    const target = event.target
    if (event.pointerType !== 'touch' || !(target === svg || (target instanceof Node && svg.contains(target)))) return
    const point = copyPoint(event)
    touches.set(event.pointerId, Object.freeze({ pointerId: event.pointerId, startSurface: 'canvas',
      start: point, current: point }))
    publish()
    if (touches.size >= 2) beginTouchNavigationPending(event)
    else if (owner.kind === 'touch-navigation-pending') {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
  }
  const move = (event: PointerEvent) => {
    const current = touches.get(event.pointerId)
    if (!current) return
    touches.set(event.pointerId, Object.freeze({ ...current, current: copyPoint(event) }))
    publish()
  }
  const terminal = (event: PointerEvent) => {
    if (!touches.delete(event.pointerId)) return
    publish()
    settleOwner()
  }
  const clear = () => {
    const hadState = touches.size > 0 || owner.kind !== 'idle'
    touches.clear()
    if (owner.kind === 'touch-navigation-pending') bindings.setTouchNavigationPending(false)
    owner = IDLE
    if (hadState) publish()
  }
  const claim: PointerOwnershipController['claim'] = (kind, pointerId) => {
    if (detached || owner.kind === 'touch-navigation-pending') return false
    if (kind === 'viewport-mouse-pan') {
      if (pointerId === undefined) return false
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
  const blur = () => clear()

  keyboard.addEventListener('pointerdown', down, true)
  keyboard.addEventListener('pointermove', move, true)
  keyboard.addEventListener('pointerup', terminal, true)
  keyboard.addEventListener('pointercancel', terminal, true)
  keyboard.addEventListener('lostpointercapture', terminal, true)
  keyboard.addEventListener('blur', blur)
  return {
    claim, release, getState: snapshot, clear,
    detach: () => {
      keyboard.removeEventListener('pointerdown', down, true)
      keyboard.removeEventListener('pointermove', move, true)
      keyboard.removeEventListener('pointerup', terminal, true)
      keyboard.removeEventListener('pointercancel', terminal, true)
      keyboard.removeEventListener('lostpointercapture', terminal, true)
      keyboard.removeEventListener('blur', blur)
      clear()
      detached = true
    },
  }
}
