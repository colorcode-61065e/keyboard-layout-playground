import { describe, expect, it, vi } from 'vitest'
import { attachViewportInteractions, isKeyboardControl } from './interactions'
import { createDefaultViewport, viewportPointToWorld, worldPointToViewport } from '../../../core/viewport/viewport'
import { emit, testSvg } from './testSvg'

function setup() {
  const { svg, raw } = testSvg()
  const keyboard = new EventTarget()
  let state = createDefaultViewport()
  const changes = vi.fn()
  let interaction: import('./interactions').ViewportInteractionState = { kind: 'idle' }
  const detach = attachViewportInteractions({ svg, keyboard: keyboard as unknown as Window,
    getState: () => state, getSize: () => ({ width: 800, height: 480 }),
    setState: next => { state = next; changes(next) }, setPanAppearance: vi.fn(),
    setInteraction: next => { interaction = next } })
  const pointer = (type: string, extras: Record<string, unknown> = {}) =>
    emit(svg, type, { pointerId: 7, pointerType: 'mouse', button: 0, clientX: 100, clientY: 100, ...extras })
  return { svg, raw, keyboard, state: () => state, interaction: () => interaction, changes, detach, pointer }
}
describe('pan event ownership', () => {
  it('normal left drag does not pan or capture', () => {
    const h = setup()
    expect(h.pointer('pointerdown').defaultPrevented).toBe(false)
    h.pointer('pointermove', { clientX: 300 })
    expect(h.state()).toEqual(createDefaultViewport())
    expect(h.raw.setPointerCapture).not.toHaveBeenCalled()
  })
  it('does not start mouse Pan when typed ownership rejects the claim', () => {
    const { svg, raw } = testSvg()
    const keyboard = new EventTarget()
    const setState = vi.fn()
    const detach = attachViewportInteractions({ svg, keyboard: keyboard as unknown as Window,
      getState: createDefaultViewport, getSize: () => ({ width: 800, height: 480 }), setState,
      setPanAppearance: vi.fn(), onMousePanOwnershipChange: vi.fn(() => false) })
    emit(svg, 'pointerdown', { pointerId: 7, pointerType: 'mouse', button: 1, clientX: 100, clientY: 100 })
    emit(svg, 'pointermove', { pointerId: 7, pointerType: 'mouse', clientX: 300, clientY: 100 })
    expect(raw.setPointerCapture).not.toHaveBeenCalled()
    expect(setState).not.toHaveBeenCalled()
    detach()
  })
  it.each(['space', 'middle'])('%s pan captures, moves from snapshot, commits and releases', mode => {
    const h = setup()
    if (mode === 'space') emit(h.keyboard, 'keydown', { code: 'Space' })
    expect(h.pointer('pointerdown', { button: mode === 'middle' ? 1 : 0 }).defaultPrevented).toBe(true)
    expect(h.raw.setPointerCapture).toHaveBeenCalledWith(7)
    expect(h.interaction()).toEqual({ kind: 'mouse-pan', pointerId: 7 })
    h.pointer('pointermove', { clientX: 200, clientY: 120 })
    h.pointer('pointermove', { clientX: 228, clientY: 164 })
    expect(h.state().centerWorld).toEqual({ x: -2, y: -1 })
    h.pointer('pointerup', { clientX: 292, clientY: 228 })
    expect(h.state().centerWorld).toEqual({ x: -3, y: -2 })
    expect(h.raw.releasePointerCapture).toHaveBeenCalledWith(7)
    expect(h.interaction()).toEqual({ kind: 'idle' })
    h.pointer('pointermove', { clientX: 999 })
    expect(h.state().centerWorld).toEqual({ x: -3, y: -2 })
  })
  it.each(['pointercancel', 'lostpointercapture'])('%s rolls back the entire pan snapshot', type => {
    const h = setup()
    h.pointer('pointerdown', { button: 1 })
    h.pointer('pointermove', { clientX: 500 })
    h.pointer(type)
    expect(h.state()).toEqual(createDefaultViewport())
    expect(h.interaction()).toEqual({ kind: 'idle' })
    expect(h.raw.releasePointerCapture).toHaveBeenCalledWith(7)
  })
  it('ignores secondary pointers and touch without introducing pinch', () => {
    const h = setup()
    h.pointer('pointerdown', { button: 1, pointerType: 'touch' })
    expect(h.raw.setPointerCapture).not.toHaveBeenCalled()
    h.pointer('pointerdown', { button: 1 })
    h.pointer('pointermove', { pointerId: 8, clientX: 400 })
    h.pointer('pointercancel', { pointerId: 8 })
    expect(h.changes).not.toHaveBeenCalled()
    h.pointer('pointermove', { clientX: 164 })
    expect(h.state().centerWorld.x).toBe(-1)
  })
  it('keyup disables Space pan, and window blur cancels / clears sticky Space', () => {
    const h = setup()
    emit(h.keyboard, 'keydown', { code: 'Space' })
    emit(h.keyboard, 'keyup', { code: 'Space' })
    h.pointer('pointerdown')
    expect(h.raw.setPointerCapture).not.toHaveBeenCalled()
    emit(h.keyboard, 'keydown', { code: 'Space' })
    h.pointer('pointerdown')
    h.pointer('pointermove', { clientX: 300 })
    emit(h.keyboard, 'blur')
    expect(h.state()).toEqual(createDefaultViewport())
    h.pointer('pointerdown')
    expect(h.raw.setPointerCapture).toHaveBeenCalledTimes(1)
  })
  it('Space default is prevented only over or focused on the viewport', () => {
    const h = setup()
    expect(emit(h.keyboard, 'keydown', { code: 'Space' }).defaultPrevented).toBe(false)
    emit(h.svg, 'pointerenter')
    expect(emit(h.keyboard, 'keydown', { code: 'Space' }).defaultPrevented).toBe(true)
    emit(h.svg, 'pointerleave')
    expect(emit(h.keyboard, 'keydown', { code: 'Space' }).defaultPrevented).toBe(false)
  })
  it('keyboard control targets are excluded including editable descendants', () => {
    for (const tag of ['input', 'textarea', 'select', 'button', 'a', 'editable descendant']) {
      const target = { closest: vi.fn(() => ({ tag })) }
      expect(isKeyboardControl(target as unknown as EventTarget)).toBe(true)
      expect(target.closest.mock.calls[0]).toEqual([
        'input, textarea, select, button, a[href], [contenteditable]:not([contenteditable="false"]), [role="textbox"]',
      ])
    }
    expect(isKeyboardControl(null)).toBe(false)
  })
  it('Space from an input neither prevents default nor arms a left drag', () => {
    const h = setup()
    const event = new Event('keydown', { cancelable: true })
    Object.defineProperties(event, { code: { value: 'Space' }, target: { value: { closest: () => ({}) } } })
    h.keyboard.dispatchEvent(event)
    h.pointer('pointerdown')
    expect(event.defaultPrevented).toBe(false)
    expect(h.raw.setPointerCapture).not.toHaveBeenCalled()
  })
  it('cleanup releases capture and removes listeners', () => {
    const h = setup()
    h.pointer('pointerdown', { button: 1 })
    h.detach()
    h.pointer('pointermove', { clientX: 400 })
    emit(h.svg, 'wheel', { deltaY: -100, clientX: 200, clientY: 200 })
    expect(h.changes).not.toHaveBeenCalled()
    expect(h.raw.releasePointerCapture).toHaveBeenCalledWith(7)
  })
})
describe('wheel', () => {
  it('zooms at the pointer and handles multiple events before React commits a new viewBox', () => {
    const h = setup()
    const size = { width: 800, height: 480 }
    const pointer = { x: 137, y: 91 }
    const anchor = viewportPointToWorld(h.state(), size, pointer)
    for (let i = 0; i < 8; i++) {
      expect(emit(h.svg, 'wheel', { deltaY: -100, deltaMode: 0,
        clientX: pointer.x, clientY: pointer.y }).defaultPrevented).toBe(true)
      const actual = worldPointToViewport(h.state(), size, anchor)
      expect(actual.x).toBeCloseTo(pointer.x, 9)
      expect(actual.y).toBeCloseTo(pointer.y, 9)
    }
  })
  it('clamps and does not consume wheel when zoom no longer changes', () => {
    const h = setup()
    const wheel = () => emit(h.svg, 'wheel', { deltaY: -1e300, deltaMode: 0, clientX: 200, clientY: 200 })
    expect(wheel().defaultPrevented).toBe(true)
    expect(h.state().pixelsPerU).toBe(512)
    expect(wheel().defaultPrevented).toBe(false)
  })
  it('does not consume outside, zero, invalid or non-cancelable wheel events', () => {
    const h = setup()
    expect(emit(h.keyboard, 'wheel', { deltaY: -100 }).defaultPrevented).toBe(false)
    for (const deltaY of [0, NaN, Infinity]) {
      expect(emit(h.svg, 'wheel', { deltaY }).defaultPrevented).toBe(false)
    }
    const event = new Event('wheel', { cancelable: false })
    Object.assign(event, { deltaY: -100, clientX: 200, clientY: 200 })
    h.svg.dispatchEvent(event)
    expect(h.changes).not.toHaveBeenCalled()
  })
  it('wheel does not interfere with an active pan snapshot', () => {
    const h = setup()
    h.pointer('pointerdown', { button: 1 })
    expect(emit(h.svg, 'wheel', { deltaY: -100, clientX: 200, clientY: 200 }).defaultPrevented).toBe(false)
    expect(h.changes).not.toHaveBeenCalled()
  })
  it('registers a local non-passive wheel listener', () => {
    const { svg } = testSvg()
    const spy = vi.spyOn(svg, 'addEventListener')
    const detach = attachViewportInteractions({ svg, keyboard: new EventTarget() as unknown as Window,
      getState: createDefaultViewport, getSize: () => ({ width: 800, height: 480 }),
      setState: vi.fn(), setPanAppearance: vi.fn() })
    expect(spy).toHaveBeenCalledWith('wheel', expect.any(Function), { passive: false })
    detach()
  })
})
