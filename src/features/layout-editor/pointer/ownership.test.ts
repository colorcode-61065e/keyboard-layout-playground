// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CancelablePointerInteractionController, InteractionCancelReason } from './cancelReason'
import { attachPointerOwnershipCoordinator } from './ownership'
import type { ViewportTouchNavigationController } from './ownership'

let svg: SVGSVGElement
const pointer = (target: EventTarget, type: string, init: Record<string, unknown>) => {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.assign(event, { pointerId: 1, pointerType: 'touch', clientX: 10, clientY: 20, isPrimary: true, ...init })
  target.dispatchEvent(event)
  return event
}
function fake(kind: 'move' | 'marquee' | 'control' = 'move'): CancelablePointerInteractionController & { cancel: ReturnType<typeof vi.fn> } {
  const cancel = vi.fn((reason: InteractionCancelReason) => { void reason; return true })
  return { cancel, ownsPointer: () => true,
    getInteraction: () => ({ kind, phase: 'active', pointerId: 1, isActive: true, isPending: false }) }
}
function navigation(result: 'active' | 'pending' = 'pending'): ViewportTouchNavigationController {
  let drivers: readonly number[] = []
  let active = false
  return {
    beginPending: vi.fn(),
    tryStartPinch: vi.fn((a, b, capture) => {
      if (result === 'active' && capture([a.pointerId, b.pointerId])) {
        active = true; drivers = [a.pointerId, b.pointerId]
        return 'active'
      }
      return result
    }),
    updatePinch: vi.fn(() => true),
    continueAsPan: vi.fn((pointer, capture) => {
      if (!capture([pointer.pointerId])) return false
      active = true; drivers = [pointer.pointerId]
      return true
    }),
    updatePan: vi.fn(() => true),
    complete: vi.fn(() => { active = false; drivers = [] }),
    cancel: vi.fn(() => { active = false; drivers = [] }),
    getDriverPointerIds: () => drivers,
    hasActiveSession: () => active,
  }
}
beforeEach(() => {
  svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  document.body.append(svg)
})
afterEach(() => svg.remove())

describe('canvas-started touch pointer ownership coordinator', () => {
  it('registers only touch, including non-primary touch, and updates by pointerId after target changes', () => {
    const states: number[] = []
    const nav = navigation()
    const controller = attachPointerOwnershipCoordinator(svg, window, { isPlacementActive: () => false,
      getMoveController: () => undefined, getControlController: () => undefined,
      getTouchNavigationController: () => nav, onStateChange: state => states.push(state.touches.length) })
    pointer(svg, 'pointerdown', { pointerId: 1, pointerType: 'mouse' })
    pointer(svg, 'pointerdown', { pointerId: 2, pointerType: 'pen' })
    expect(controller.getState().touches).toHaveLength(0)
    pointer(svg, 'pointerdown', { pointerId: 3, isPrimary: false, clientX: 30 })
    pointer(window, 'pointermove', { pointerId: 3, isPrimary: false, clientX: 80, clientY: 90 })
    expect(controller.getState().touches[0]).toMatchObject({ pointerId: 3, startSurface: 'canvas',
      start: { x: 30, y: 20 }, current: { x: 80, y: 90 } })
    expect(states).toEqual([1, 1])
    controller.detach()
  })
  it('admits a single Canvas touch by registry identity instead of isPrimary', () => {
    const nav = navigation()
    const controller = attachPointerOwnershipCoordinator(svg, window, { isPlacementActive: () => false,
      getMoveController: () => undefined, getControlController: () => undefined,
      getTouchNavigationController: () => nav })
    expect(controller.canStartDocumentPointer(7, 'touch')).toBe(false)
    pointer(svg, 'pointerdown', { pointerId: 7, isPrimary: false })
    expect(controller.canStartDocumentPointer(7, 'touch')).toBe(true)
    expect(controller.canStartDocumentPointer(8, 'touch')).toBe(false)
    expect(controller.claim('move', 7)).toBe(true)
    expect(controller.canStartDocumentPointer(7, 'touch')).toBe(false)
    controller.detach()
  })
  it('ignores bubbling implicit child capture loss after capture moves to the root SVG', () => {
    const child = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
    svg.append(child)
    const captured = new Set<number>()
    Object.assign(svg, {
      setPointerCapture: vi.fn((pointerId: number) => captured.add(pointerId)),
      hasPointerCapture: vi.fn((pointerId: number) => captured.has(pointerId)),
      releasePointerCapture: vi.fn((pointerId: number) => captured.delete(pointerId)),
    })
    const nav = navigation()
    const controller = attachPointerOwnershipCoordinator(svg, window, { isPlacementActive: () => false,
      getMoveController: () => undefined, getControlController: () => undefined,
      getTouchNavigationController: () => nav })
    pointer(child, 'pointerdown', { pointerId: 5 })
    captured.add(5)
    pointer(child, 'lostpointercapture', { pointerId: 5 })
    expect(controller.getState().touches.map(item => item.pointerId)).toEqual([5])
    captured.delete(5)
    pointer(svg, 'lostpointercapture', { pointerId: 5 })
    expect(controller.getState().touches).toEqual([])
    controller.detach()
  })
  it('removes only the terminal pointer for up, cancel, and lost capture without stale IDs', () => {
    const nav = navigation()
    const controller = attachPointerOwnershipCoordinator(svg, window, { isPlacementActive: () => true,
      getMoveController: () => undefined, getControlController: () => undefined,
      getTouchNavigationController: () => nav })
    for (const pointerId of [1, 2, 3]) pointer(svg, 'pointerdown', { pointerId, isPrimary: pointerId === 1 })
    pointer(window, 'pointerup', { pointerId: 2 })
    expect(controller.getState().touches.map(item => item.pointerId)).toEqual([1, 3])
    pointer(window, 'pointercancel', { pointerId: 1 })
    pointer(window, 'lostpointercapture', { pointerId: 3 })
    expect(controller.getState().touches).toEqual([])
    controller.detach()
  })
  it('deduplicates repeated IDs across three or more touches', () => {
    const nav = navigation()
    const controller = attachPointerOwnershipCoordinator(svg, window, { isPlacementActive: () => true,
      getMoveController: () => undefined, getControlController: () => undefined,
      getTouchNavigationController: () => nav })
    for (const pointerId of [1, 2, 2, 3, 4]) pointer(svg, 'pointerdown', { pointerId })
    expect(controller.getState().touches.map(item => item.pointerId)).toEqual([1, 2, 3, 4])
    controller.detach()
  })
  it('clears on window blur, detach/unmount, and the same detach boundary used by session replacement', () => {
    const nav = navigation()
    const controller = attachPointerOwnershipCoordinator(svg, window, { isPlacementActive: () => false,
      getMoveController: () => undefined, getControlController: () => undefined,
      getTouchNavigationController: () => nav })
    pointer(svg, 'pointerdown', { pointerId: 1 }); pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false })
    expect(controller.getState().owner.kind).toBe('touch-navigation-pending')
    window.dispatchEvent(new Event('blur'))
    expect(controller.getState()).toEqual({ owner: { kind: 'idle' }, touches: [], driverPointerIds: [] })
    pointer(svg, 'pointerdown', { pointerId: 9 })
    controller.detach()
    expect(controller.getState()).toEqual({ owner: { kind: 'idle' }, touches: [], driverPointerIds: [] })
    expect(nav.cancel).toHaveBeenCalled()
  })
  it('preempts a document interaction once, enters pending without changing viewport, and waits for all tracked touches', () => {
    const move = fake('move'); const control = fake('control'); const nav = navigation()
    const controller = attachPointerOwnershipCoordinator(svg, window, { isPlacementActive: () => false,
      getMoveController: () => move, getControlController: () => control,
      getTouchNavigationController: () => nav })
    controller.claim('move', 1)
    pointer(svg, 'pointerdown', { pointerId: 1 })
    const second = pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false })
    expect(second.defaultPrevented).toBe(true)
    expect(move.cancel).toHaveBeenCalledOnce(); expect(control.cancel).toHaveBeenCalledOnce()
    expect(move.cancel).toHaveBeenCalledWith('navigation-preempt')
    expect(controller.getState().owner.kind).toBe('touch-navigation-pending')
    pointer(svg, 'pointerdown', { pointerId: 3, isPrimary: false })
    expect(move.cancel).toHaveBeenCalledOnce(); expect(control.cancel).toHaveBeenCalledOnce()
    pointer(window, 'pointerup', { pointerId: 1 }); pointer(window, 'pointerup', { pointerId: 2 })
    expect(controller.getState().owner.kind).toBe('touch-navigation-pending')
    pointer(window, 'pointerup', { pointerId: 3 })
    expect(controller.getState().owner.kind).toBe('idle')
    expect(nav.beginPending).toHaveBeenCalledOnce()
    expect(nav.complete).toHaveBeenCalledOnce()
    controller.detach()
  })
  it('starts from the first touch current position and ignores a second touch that began outside the Canvas', () => {
    const nav = navigation()
    const controller = attachPointerOwnershipCoordinator(svg, window, { isPlacementActive: () => false,
      getMoveController: () => undefined, getControlController: () => undefined,
      getTouchNavigationController: () => nav })
    pointer(svg, 'pointerdown', { pointerId: 1, clientX: 10, clientY: 20 })
    pointer(window, 'pointermove', { pointerId: 1, clientX: 90, clientY: 70 })
    pointer(document.body, 'pointerdown', { pointerId: 2, isPrimary: false, clientX: 200 })
    expect(nav.beginPending).not.toHaveBeenCalled()
    pointer(svg, 'pointerdown', { pointerId: 3, isPrimary: false, clientX: 240, clientY: 80 })
    expect(nav.tryStartPinch).toHaveBeenCalledWith(
      expect.objectContaining({ pointerId: 1, current: { x: 90, y: 70 } }),
      expect.objectContaining({ pointerId: 3, current: { x: 240, y: 80 } }),
      expect.any(Function),
    )
    controller.detach()
  })
  it('keeps exclusive Placement ownership when an additional touch starts', () => {
    const move = fake(); const nav = navigation()
    const controller = attachPointerOwnershipCoordinator(svg, window, { isPlacementActive: () => true,
      getMoveController: () => move, getControlController: () => undefined,
      getTouchNavigationController: () => nav })
    controller.claim('placement')
    pointer(svg, 'pointerdown', { pointerId: 1 }); pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false })
    expect(controller.getState().owner.kind).toBe('placement')
    expect(move.cancel).not.toHaveBeenCalled(); expect(nav.beginPending).not.toHaveBeenCalled()
    controller.detach()
  })
  it('does not preempt mouse Pan or reinterpret its already-contacting touches later', () => {
    const nav = navigation()
    const controller = attachPointerOwnershipCoordinator(svg, window, { isPlacementActive: () => false,
      getMoveController: () => undefined, getControlController: () => undefined,
      getTouchNavigationController: () => nav })
    expect(controller.claim('viewport-mouse-pan', 90)).toBe(true)
    pointer(svg, 'pointerdown', { pointerId: 1 })
    pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false })
    expect(nav.beginPending).not.toHaveBeenCalled()
    controller.release('viewport-mouse-pan', 90)
    pointer(window, 'pointermove', { pointerId: 1, clientX: 80 })
    expect(nav.beginPending).not.toHaveBeenCalled()
    pointer(window, 'pointerup', { pointerId: 1 })
    pointer(window, 'pointerup', { pointerId: 2 })
    pointer(svg, 'pointerdown', { pointerId: 3 })
    pointer(svg, 'pointerdown', { pointerId: 4, isPrimary: false })
    expect(nav.beginPending).toHaveBeenCalledOnce()
    controller.detach()
  })

  it('keeps the oldest active pair, ignores an extra touch, continues as Pan, and restarts Pinch', () => {
    const captured = new Set<number>()
    Object.assign(svg, {
      setPointerCapture: vi.fn((pointerId: number) => captured.add(pointerId)),
      hasPointerCapture: vi.fn((pointerId: number) => captured.has(pointerId)),
      releasePointerCapture: vi.fn((pointerId: number) => captured.delete(pointerId)),
    })
    const nav = navigation('active')
    const controller = attachPointerOwnershipCoordinator(svg, window, { isPlacementActive: () => false,
      getMoveController: () => undefined, getControlController: () => undefined,
      getTouchNavigationController: () => nav })
    pointer(svg, 'pointerdown', { pointerId: 10 })
    pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false })
    expect(controller.getState().owner.kind).toBe('viewport-touch-navigation')
    expect(controller.getState().driverPointerIds).toEqual([10, 2])
    pointer(svg, 'pointerdown', { pointerId: 1, isPrimary: false })
    pointer(svg, 'pointermove', { pointerId: 1, clientX: 999 })
    expect(controller.getState().driverPointerIds).toEqual([10, 2])
    expect(nav.updatePinch).not.toHaveBeenCalled()
    pointer(svg, 'pointerup', { pointerId: 1 })
    expect(controller.getState().driverPointerIds).toEqual([10, 2])
    pointer(svg, 'pointerup', { pointerId: 10 })
    expect(controller.getState().driverPointerIds).toEqual([2])
    pointer(svg, 'pointerdown', { pointerId: 7, isPrimary: false })
    expect(controller.getState().driverPointerIds).toEqual([2, 7])
    pointer(svg, 'pointerup', { pointerId: 2 })
    pointer(svg, 'pointerup', { pointerId: 7 })
    expect(controller.getState()).toEqual({ owner: { kind: 'idle' }, touches: [], driverPointerIds: [] })
    controller.detach()
  })

  it('rolls back and clears every tracked pointer when an active driver is cancelled', () => {
    Object.assign(svg, { setPointerCapture: vi.fn(), hasPointerCapture: vi.fn(() => true),
      releasePointerCapture: vi.fn() })
    const nav = navigation('active')
    const controller = attachPointerOwnershipCoordinator(svg, window, { isPlacementActive: () => false,
      getMoveController: () => undefined, getControlController: () => undefined,
      getTouchNavigationController: () => nav })
    pointer(svg, 'pointerdown', { pointerId: 1 })
    pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false })
    pointer(svg, 'pointerdown', { pointerId: 3, isPrimary: false })
    pointer(svg, 'pointercancel', { pointerId: 1 })
    expect(nav.cancel).toHaveBeenCalledWith('pointer-cancel')
    expect(controller.getState()).toEqual({ owner: { kind: 'idle' }, touches: [], driverPointerIds: [] })
    controller.detach()
  })
  it('removes a cancelled non-driver touch without restarting or rolling back the active pair', () => {
    Object.assign(svg, { setPointerCapture: vi.fn(), hasPointerCapture: vi.fn(() => true),
      releasePointerCapture: vi.fn() })
    const nav = navigation('active')
    const controller = attachPointerOwnershipCoordinator(svg, window, { isPlacementActive: () => false,
      getMoveController: () => undefined, getControlController: () => undefined,
      getTouchNavigationController: () => nav })
    pointer(svg, 'pointerdown', { pointerId: 8 })
    pointer(svg, 'pointerdown', { pointerId: 9, isPrimary: false })
    pointer(svg, 'pointerdown', { pointerId: 3, isPrimary: false })
    pointer(svg, 'pointercancel', { pointerId: 3 })
    expect(nav.cancel).not.toHaveBeenCalled()
    expect(nav.tryStartPinch).toHaveBeenCalledOnce()
    expect(controller.getState().driverPointerIds).toEqual([8, 9])
    expect(controller.getState().touches.map(item => item.pointerId)).toEqual([8, 9])
    controller.detach()
  })
  it('keeps registry and ownership isolated across EditorViewport instances', () => {
    const secondSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    document.body.append(secondSvg)
    Object.assign(svg, { setPointerCapture: vi.fn(), hasPointerCapture: vi.fn(() => false),
      releasePointerCapture: vi.fn() })
    Object.assign(secondSvg, { setPointerCapture: vi.fn(), hasPointerCapture: vi.fn(() => false),
      releasePointerCapture: vi.fn() })
    const firstNav = navigation('active'); const secondNav = navigation('active')
    const first = attachPointerOwnershipCoordinator(svg, window, { isPlacementActive: () => false,
      getMoveController: () => undefined, getControlController: () => undefined,
      getTouchNavigationController: () => firstNav })
    const second = attachPointerOwnershipCoordinator(secondSvg, window, { isPlacementActive: () => false,
      getMoveController: () => undefined, getControlController: () => undefined,
      getTouchNavigationController: () => secondNav })
    pointer(svg, 'pointerdown', { pointerId: 1 }); pointer(svg, 'pointerdown', { pointerId: 2 })
    expect(first.getState().touches.map(item => item.pointerId)).toEqual([1, 2])
    expect(second.getState().touches).toEqual([])
    pointer(secondSvg, 'pointerdown', { pointerId: 7 }); pointer(secondSvg, 'pointerdown', { pointerId: 8 })
    expect(first.getState().touches.map(item => item.pointerId)).toEqual([1, 2])
    expect(second.getState().touches.map(item => item.pointerId)).toEqual([7, 8])
    first.detach(); second.detach(); secondSvg.remove()
  })
})
