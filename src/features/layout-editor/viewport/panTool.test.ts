// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultViewport } from '../../../core/viewport/viewport'
import { attachPointerOwnershipCoordinator, type ViewportTouchNavigationController } from '../pointer/ownership'
import { attachViewportInteractions, type ViewportInteractionState } from './interactions'
import { emit, matrix, testSvg } from './testSvg'
import { createViewportTouchNavigationController } from './touchNavigation'

// The "Move view" tool: one finger (or the primary mouse / pen button) pans, as the alternative to two-finger
// navigation (WCAG 2.5.1). Pinch keeps working on top of it.

describe('touch navigation: one-finger pan for the Move view tool', () => {
  it('pans from the first touch and turns into a pinch when a second finger arrives', () => {
    const { svg, raw } = testSvg(matrix(1, 0, 0, 1, 0, 0))
    raw.viewBox.baseVal = { x: 0, y: 0, width: 800, height: 480 }
    let state = createDefaultViewport()
    let interaction: ViewportInteractionState = { kind: 'idle' }
    const controller = createViewportTouchNavigationController({ svg, getState: () => state,
      getSize: () => ({ width: 800, height: 480 }), setState: next => { state = next }, setInteraction: next => { interaction = next } })
    const capture = vi.fn(() => true)
    expect(controller.startPan!({ pointerId: 1, current: { x: 400, y: 240 } }, capture)).toBe(true)
    expect(interaction).toEqual({ kind: 'touch-pan', pointerId: 1 })
    expect(capture).toHaveBeenCalledWith([1])
    expect(controller.updatePan({ pointerId: 1, current: { x: 464, y: 272 } })).toBe(true)
    expect(state.centerWorld.x).toBeCloseTo(-1, 10)
    expect(state.centerWorld.y).toBeCloseTo(-0.5, 10)
    expect(controller.hasActiveSession()).toBe(true)
    const beforePinch = state
    expect(controller.tryStartPinch({ pointerId: 1, current: { x: 464, y: 272 } }, { pointerId: 2, current: { x: 664, y: 272 } }, capture)).toBe('active')
    expect(state).toEqual(beforePinch)
    expect(interaction).toEqual({ kind: 'touch-pinch', pointerIds: [1, 2] })
    controller.complete()
    expect(interaction).toEqual({ kind: 'idle' })
  })
})

describe('pointer ownership: the Move view tool takes a single canvas touch', () => {
  let svg: SVGSVGElement
  beforeEach(() => {
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    Object.assign(svg, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn(), hasPointerCapture: vi.fn(() => false) })
    document.body.append(svg)
  })
  afterEach(() => svg.remove())
  const touch = (target: EventTarget, type: string, init: Record<string, unknown> = {}) => {
    const event = new Event(type, { bubbles: true, cancelable: true })
    Object.assign(event, { pointerId: 1, pointerType: 'touch', clientX: 10, clientY: 20, isPrimary: true, ...init })
    target.dispatchEvent(event)
    return event
  }
  function navigation() {
    let drivers: readonly number[] = []
    return {
      beginPending: vi.fn(), tryStartPinch: vi.fn(() => 'pending' as const), updatePinch: vi.fn(() => true),
      continueAsPan: vi.fn(() => true),
      startPan: vi.fn((pointer: { pointerId: number }, capture: (ids: readonly number[]) => boolean) => {
        if (!capture([pointer.pointerId])) return false
        drivers = [pointer.pointerId]
        return true
      }),
      updatePan: vi.fn(() => true),
      complete: vi.fn(() => { drivers = [] }), cancel: vi.fn(() => { drivers = [] }),
      getDriverPointerIds: () => drivers, hasActiveSession: () => drivers.length > 0,
    } satisfies ViewportTouchNavigationController
  }
  const attach = (nav: ViewportTouchNavigationController, panTool: () => boolean, placement = () => false) =>
    attachPointerOwnershipCoordinator(svg, window, { isPlacementActive: placement,
      getMoveController: () => undefined, getControlController: () => undefined,
      getTouchNavigationController: () => nav, isPanToolActive: panTool })

  it('starts a pan, keeps the press from the editor, updates it and ends it on release', () => {
    const nav = navigation()
    const controller = attach(nav, () => true)
    const editor = vi.fn()
    svg.addEventListener('pointerdown', editor)
    const down = touch(svg, 'pointerdown')
    expect(nav.startPan).toHaveBeenCalledTimes(1)
    expect(controller.getState().owner).toEqual({ kind: 'viewport-touch-navigation' })
    expect(down.defaultPrevented).toBe(true)
    expect(editor).not.toHaveBeenCalled()
    expect(controller.canStartDocumentPointer(1, 'touch')).toBe(false)
    touch(window, 'pointermove', { clientX: 60 })
    expect(nav.updatePan).toHaveBeenCalledTimes(1)
    touch(window, 'pointerup', { clientX: 60 })
    expect(nav.complete).toHaveBeenCalledTimes(1)
    expect(controller.getState().owner).toEqual({ kind: 'idle' })
    controller.detach()
  })

  it('leaves a single touch to the editor when the tool is off or a key is being placed', () => {
    for (const [panTool, placement] of [[false, false], [true, true]] as const) {
      const nav = navigation()
      const controller = attach(nav, () => panTool, () => placement)
      touch(svg, 'pointerdown')
      expect(nav.startPan).not.toHaveBeenCalled()
      expect(controller.getState().owner.kind).not.toBe('viewport-touch-navigation')
      touch(window, 'pointerup')
      controller.detach()
    }
  })
})

describe('mouse and pen: the Move view tool pans with the primary button', () => {
  it.each(['mouse', 'pen'])('%s primary-button drag pans only while the tool is on', pointerType => {
    const { svg, raw } = testSvg()
    let state = createDefaultViewport()
    let tool = false
    const detach = attachViewportInteractions({ svg, keyboard: new EventTarget() as unknown as Window,
      getState: () => state, getSize: () => ({ width: 800, height: 480 }), setState: next => { state = next },
      setPanAppearance: vi.fn(), isPanTool: () => tool })
    const press = (type: string, clientX: number) => emit(svg, type, { pointerId: 3, pointerType, button: 0, clientX, clientY: 100 })
    press('pointerdown', 100); press('pointermove', 164); press('pointerup', 164)
    expect(state).toEqual(createDefaultViewport())
    tool = true
    press('pointerdown', 100); press('pointermove', 164); press('pointerup', 164)
    expect(state.centerWorld.x).toBeCloseTo(-1, 10)
    expect(raw.setPointerCapture).toHaveBeenCalledWith(3)
    detach()
  })

  it('never handles touch here: touch goes through touch navigation', () => {
    const { svg, raw } = testSvg()
    const setState = vi.fn()
    const detach = attachViewportInteractions({ svg, keyboard: new EventTarget() as unknown as Window,
      getState: createDefaultViewport, getSize: () => ({ width: 800, height: 480 }), setState,
      setPanAppearance: vi.fn(), isPanTool: () => true })
    emit(svg, 'pointerdown', { pointerId: 4, pointerType: 'touch', button: 0, clientX: 100, clientY: 100 })
    emit(svg, 'pointermove', { pointerId: 4, pointerType: 'touch', clientX: 200, clientY: 100 })
    expect(setState).not.toHaveBeenCalled()
    expect(raw.setPointerCapture).not.toHaveBeenCalled()
    detach()
  })
})
