import { describe, expect, it, vi } from 'vitest'
import { createDefaultViewport } from '../../../core/viewport/viewport'
import type { ViewportInteractionState } from './interactions'
import { matrix, testSvg } from './testSvg'
import { createViewportTouchNavigationController } from './touchNavigation'

const pointer = (pointerId: number, x: number, y: number) => ({ pointerId, current: { x, y } })

function setup() {
  const { svg, raw } = testSvg(matrix(1, 0, 0, 1, 0, 0))
  raw.viewBox.baseVal = { x: 0, y: 0, width: 800, height: 480 }
  let state = createDefaultViewport()
  let size = { width: 800, height: 480 }
  let interaction: ViewportInteractionState = { kind: 'idle' }
  const changes = vi.fn()
  const controller = createViewportTouchNavigationController({ svg,
    getState: () => state, getSize: () => size,
    setState: next => { state = next; changes(next) }, setInteraction: next => { interaction = next } })
  const capture = vi.fn(() => true)
  return { raw, controller, capture, state: () => state, interaction: () => interaction, changes,
    setSize: (next: { width: number; height: number }) => { size = next } }
}

describe('touch viewport navigation controller', () => {
  it('starts without a jump and recomputes two-finger Pan and Pinch from the segment snapshot', () => {
    const h = setup()
    const a = pointer(1, 300, 240); const b = pointer(2, 500, 240)
    h.controller.beginPending()
    expect(h.controller.tryStartPinch(a, b, h.capture)).toBe('active')
    expect(h.state()).toEqual(createDefaultViewport())
    expect(h.interaction()).toEqual({ kind: 'touch-pinch', pointerIds: [1, 2] })
    expect(h.capture).toHaveBeenCalledWith([1, 2])

    expect(h.controller.updatePinch(pointer(1, 364, 272), pointer(2, 564, 272))).toBe(true)
    expect(h.state().centerWorld).toEqual({ x: -1, y: -0.5 })
    expect(h.controller.updatePinch(pointer(1, 200, 240), pointer(2, 600, 240))).toBe(true)
    expect(h.state()).toEqual({ centerWorld: { x: 0, y: 0 }, pixelsPerU: 128 })
  })

  it('continues as one-finger Pan and restarts Pinch from the current viewport without a jump', () => {
    const h = setup()
    h.controller.beginPending()
    h.controller.tryStartPinch(pointer(1, 300, 240), pointer(2, 500, 240), h.capture)
    h.controller.updatePinch(pointer(1, 364, 272), pointer(2, 564, 272))
    const beforePan = h.state()
    expect(h.controller.continueAsPan(pointer(1, 364, 272), h.capture)).toBe(true)
    expect(h.state()).toBe(beforePan)
    expect(h.interaction()).toEqual({ kind: 'touch-pan', pointerId: 1 })
    expect(h.controller.updatePan(pointer(1, 428, 304))).toBe(true)
    expect(h.state().centerWorld).toEqual({ x: -2, y: -1 })

    const beforeRestart = h.state()
    expect(h.controller.tryStartPinch(pointer(1, 428, 304), pointer(3, 628, 304), h.capture)).toBe('active')
    expect(h.state()).toEqual(beforeRestart)
    expect(h.interaction()).toEqual({ kind: 'touch-pinch', pointerIds: [1, 3] })
  })

  it('keeps near-zero input pending and activates using the later current positions', () => {
    const h = setup()
    h.controller.beginPending()
    expect(h.controller.tryStartPinch(pointer(1, 300, 240), pointer(2, 300, 240), h.capture)).toBe('pending')
    expect(h.capture).not.toHaveBeenCalled()
    expect(h.state()).toEqual(createDefaultViewport())
    expect(h.controller.tryStartPinch(pointer(1, 300, 240), pointer(2, 420, 240), h.capture)).toBe('active')
    expect(h.state()).toEqual(createDefaultViewport())
  })

  it('rolls the entire multi-segment session back to its first viewport on cancel', () => {
    const h = setup()
    const start = h.state()
    h.controller.beginPending()
    h.controller.tryStartPinch(pointer(1, 300, 240), pointer(2, 500, 240), h.capture)
    h.controller.updatePinch(pointer(1, 364, 272), pointer(2, 564, 272))
    h.controller.continueAsPan(pointer(1, 364, 272), h.capture)
    h.controller.updatePan(pointer(1, 428, 304))
    expect(h.state()).not.toEqual(start)
    h.controller.cancel('pointer-cancel')
    expect(h.state()).toEqual(start)
    expect(h.interaction()).toEqual({ kind: 'idle' })
    expect(h.controller.getDriverPointerIds()).toEqual([])
  })

  it('rejects active segment size changes and coordinate conversion failures', () => {
    const h = setup()
    h.controller.beginPending()
    h.controller.tryStartPinch(pointer(1, 300, 240), pointer(2, 500, 240), h.capture)
    h.setSize({ width: 700, height: 480 })
    expect(h.controller.updatePinch(pointer(1, 320, 240), pointer(2, 520, 240))).toBe(false)
    h.setSize({ width: 800, height: 480 })
    h.raw.getScreenCTM.mockReturnValue(null)
    expect(h.controller.updatePinch(pointer(1, 320, 240), pointer(2, 520, 240))).toBe(false)
  })
})
