// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CancelablePointerInteractionController, InteractionCancelReason } from './cancelReason'
import { attachPointerOwnershipCoordinator } from './ownership'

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
beforeEach(() => {
  svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  document.body.append(svg)
})
afterEach(() => svg.remove())

describe('canvas-started touch pointer ownership coordinator', () => {
  it('registers only touch, including non-primary touch, and updates by pointerId after target changes', () => {
    const states: number[] = []
    const controller = attachPointerOwnershipCoordinator(svg, window, { isPlacementActive: () => false,
      getMoveController: () => undefined, getControlController: () => undefined,
      setTouchNavigationPending: vi.fn(), onStateChange: state => states.push(state.touches.length) })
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
  it('removes only the terminal pointer for up, cancel, and lost capture without stale IDs', () => {
    const controller = attachPointerOwnershipCoordinator(svg, window, { isPlacementActive: () => true,
      getMoveController: () => undefined, getControlController: () => undefined, setTouchNavigationPending: vi.fn() })
    for (const pointerId of [1, 2, 3]) pointer(svg, 'pointerdown', { pointerId, isPrimary: pointerId === 1 })
    pointer(window, 'pointerup', { pointerId: 2 })
    expect(controller.getState().touches.map(item => item.pointerId)).toEqual([1, 3])
    pointer(window, 'pointercancel', { pointerId: 1 })
    pointer(window, 'lostpointercapture', { pointerId: 3 })
    expect(controller.getState().touches).toEqual([])
    controller.detach()
  })
  it('deduplicates repeated IDs across three or more touches', () => {
    const controller = attachPointerOwnershipCoordinator(svg, window, { isPlacementActive: () => true,
      getMoveController: () => undefined, getControlController: () => undefined, setTouchNavigationPending: vi.fn() })
    for (const pointerId of [1, 2, 2, 3, 4]) pointer(svg, 'pointerdown', { pointerId })
    expect(controller.getState().touches.map(item => item.pointerId)).toEqual([1, 2, 3, 4])
    controller.detach()
  })
  it('clears on window blur, detach/unmount, and the same detach boundary used by session replacement', () => {
    const pending = vi.fn()
    const controller = attachPointerOwnershipCoordinator(svg, window, { isPlacementActive: () => false,
      getMoveController: () => undefined, getControlController: () => undefined, setTouchNavigationPending: pending })
    pointer(svg, 'pointerdown', { pointerId: 1 }); pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false })
    expect(controller.getState().owner.kind).toBe('touch-navigation-pending')
    window.dispatchEvent(new Event('blur'))
    expect(controller.getState()).toEqual({ owner: { kind: 'idle' }, touches: [] })
    pointer(svg, 'pointerdown', { pointerId: 9 })
    controller.detach()
    expect(controller.getState()).toEqual({ owner: { kind: 'idle' }, touches: [] })
    expect(pending).toHaveBeenLastCalledWith(false)
  })
  it('preempts a document interaction once, enters pending without changing viewport, and waits for all tracked touches', () => {
    const move = fake('move'); const control = fake('control'); const pending = vi.fn()
    const controller = attachPointerOwnershipCoordinator(svg, window, { isPlacementActive: () => false,
      getMoveController: () => move, getControlController: () => control, setTouchNavigationPending: pending })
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
    expect(pending.mock.calls).toEqual([[true], [false]])
    controller.detach()
  })
  it('keeps exclusive Placement ownership when an additional touch starts', () => {
    const move = fake(); const pending = vi.fn()
    const controller = attachPointerOwnershipCoordinator(svg, window, { isPlacementActive: () => true,
      getMoveController: () => move, getControlController: () => undefined, setTouchNavigationPending: pending })
    controller.claim('placement')
    pointer(svg, 'pointerdown', { pointerId: 1 }); pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false })
    expect(controller.getState().owner.kind).toBe('placement')
    expect(move.cancel).not.toHaveBeenCalled(); expect(pending).not.toHaveBeenCalled()
    controller.detach()
  })
})
