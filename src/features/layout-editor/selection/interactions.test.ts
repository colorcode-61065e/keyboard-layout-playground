import { describe, expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { selectKeys } from '../../../core/editor/selectionState'
import type { SelectionState } from '../../../core/editor/selectionState'
import { createDefaultViewport } from '../../../core/viewport/viewport'
import { attachViewportInteractions } from '../viewport/interactions'
import { emit, matrix, testSvg } from '../viewport/testSvg'
import { attachEditorSelectionInteractions } from './interactions'
import type { HoverTarget } from './interactions'

function setup(ctm = matrix(64, 0, 0, 64, 400, 240)) {
  const { svg, raw } = testSvg(ctm)
  const keyboard = new EventTarget()
  const layout = createDefaultLayout({ name: 'Interactions' })
  const first = createDefaultKey({ id: 'a', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
  first.groupId = 'g'
  const second = createDefaultKey({ id: 'b', position: { x: 1, y: 0 }, primary: { width: 1, height: 1 } })
  second.groupId = 'g'
  layout.keys = [first, second]
  layout.groups = [{ id: 'g', name: 'Group', color: '#6655AA' }]
  const groupAreas = [{ groupId: 'g', bounds: { x: -.2, y: -.4, width: 2.4, height: 1.6 } }]
  let viewport = createDefaultViewport()
  let selection: SelectionState = selectKeys(layout.keys, [])
  let hover: HoverTarget
  const selectionChanges = vi.fn(), hoverChanges = vi.fn(), viewportChanges = vi.fn()
  // Viewport listener must own pan before the selection listener observes defaultPrevented.
  const detachViewport = attachViewportInteractions({ svg, keyboard: keyboard as unknown as Window,
    getState: () => viewport, getSize: () => ({ width: 800, height: 480 }),
    setState: next => { viewport = next; viewportChanges(next) }, setPanAppearance: vi.fn() })
  const detachSelection = attachEditorSelectionInteractions({ svg, keyboard: keyboard as unknown as Window,
    getLayout: () => layout, getGroupAreas: () => groupAreas, getSelection: () => selection,
    setSelection: next => { selection = next; selectionChanges(next) },
    setHover: next => { hover = next; hoverChanges(next) }, isEditorFocused: () => true })
  const pointer = (type: string, world: { x: number; y: number }, extras: Record<string, unknown> = {}) =>
    emit(svg, type, { pointerId: 7, pointerType: 'mouse', button: 0, buttons: type === 'pointermove' ? 0 : 1,
      clientX: ctm.a * world.x + ctm.c * world.y + ctm.e,
      clientY: ctm.b * world.x + ctm.d * world.y + ctm.f, ...extras })
  return { svg, raw, keyboard, layout, selection: () => selection, hover: () => hover,
    selectionChanges, hoverChanges, viewportChanges, pointer,
    detach: () => { detachSelection(); detachViewport() } }
}

describe('selection Pointer interactions', () => {
  it('normal primary down selects a Key and background clears it', () => {
    const h = setup()
    h.pointer('pointerdown', { x: .5, y: .5 })
    expect(h.selection()).toEqual({ selectedKeyIds: ['a'], activeKeyId: 'a' })
    expect(h.raw.focus).toHaveBeenCalledWith({ preventScroll: true })
    h.pointer('pointerdown', { x: 4, y: 4 })
    expect(h.selection()).toEqual({ selectedKeyIds: [] })
  })
  it.each(['touch', 'pen'])('%s primary down uses the same Formal selection path', pointerType => {
    const h = setup()
    h.pointer('pointerdown', { x: 1.5, y: .5 }, { pointerType })
    expect(h.selection()).toEqual({ selectedKeyIds: ['b'], activeKeyId: 'b' })
  })
  it('Shift primary down toggles Keys', () => {
    const h = setup()
    h.pointer('pointerdown', { x: .5, y: .5 })
    h.pointer('pointerdown', { x: 1.5, y: .5 }, { shiftKey: true })
    expect(h.selection()).toEqual({ selectedKeyIds: ['a', 'b'], activeKeyId: 'b' })
    h.pointer('pointerdown', { x: 1.5, y: .5 }, { shiftKey: true })
    expect(h.selection()).toEqual({ selectedKeyIds: ['a'], activeKeyId: 'a' })
  })
  it('Group padding/name area selects Group while a Key inside wins', () => {
    const h = setup()
    h.pointer('pointerdown', { x: .5, y: -.2 })
    expect(h.selection()).toEqual({ selectedKeyIds: ['a', 'b'], activeKeyId: 'a' })
    h.pointer('pointerdown', { x: 1.5, y: .5 })
    expect(h.selection()).toEqual({ selectedKeyIds: ['b'], activeKeyId: 'b' })
  })
  it('Shift background is a no-op and Shift Group unions', () => {
    const h = setup()
    h.pointer('pointerdown', { x: .5, y: .5 })
    h.pointer('pointerdown', { x: 4, y: 4 }, { shiftKey: true })
    expect(h.selection()).toEqual({ selectedKeyIds: ['a'], activeKeyId: 'a' })
    h.pointer('pointerdown', { x: .5, y: -.2 }, { shiftKey: true })
    expect(h.selection()).toEqual({ selectedKeyIds: ['a', 'b'], activeKeyId: 'a' })
  })
  it.each(['middle', 'space'])('%s pan owns pointerdown and never changes Selection', mode => {
    const h = setup()
    h.pointer('pointerdown', { x: .5, y: .5 })
    h.selectionChanges.mockClear()
    if (mode === 'space') emit(h.keyboard, 'keydown', { code: 'Space' })
    h.pointer('pointerdown', { x: 1.5, y: .5 }, { button: mode === 'middle' ? 1 : 0 })
    h.pointer('pointermove', { x: 3, y: 2 }, { buttons: mode === 'middle' ? 4 : 1 })
    h.pointer('pointerup', { x: 3, y: 2 }, { button: mode === 'middle' ? 1 : 0, buttons: 0 })
    expect(h.selectionChanges).not.toHaveBeenCalled()
    expect(h.selection()).toEqual({ selectedKeyIds: ['a'], activeKeyId: 'a' })
    expect(h.viewportChanges).toHaveBeenCalled()
    expect(h.hover()).toBeUndefined()
  })
  it('pointercancel does not create an intermediate Selection state', () => {
    const h = setup()
    h.pointer('pointerdown', { x: .5, y: .5 })
    h.selectionChanges.mockClear()
    h.pointer('pointercancel', { x: .5, y: .5 })
    expect(h.selection()).toEqual({ selectedKeyIds: ['a'], activeKeyId: 'a' })
    expect(h.selectionChanges).not.toHaveBeenCalled()
  })
  it('does not clear Selection when the shared CTM adapter cannot invert', () => {
    const h = setup()
    h.pointer('pointerdown', { x: .5, y: .5 })
    h.raw.getScreenCTM.mockReturnValue(null as never)
    h.pointer('pointerdown', { x: 4, y: 4 })
    expect(h.selection()).toEqual({ selectedKeyIds: ['a'], activeKeyId: 'a' })
  })
  it('hits the same World Key through a zoomed and panned CTM', () => {
    const h = setup(matrix(128, 0, 0, 128, -320, 96))
    h.pointer('pointermove', { x: 1.5, y: .5 })
    expect(h.hover()).toEqual({ type: 'key', keyId: 'b' })
    h.pointer('pointerdown', { x: 1.5, y: .5 })
    expect(h.selection()).toEqual({ selectedKeyIds: ['b'], activeKeyId: 'b' })
  })
  it('Escape clears only through the focused editor boundary', () => {
    const h = setup()
    h.pointer('pointerdown', { x: .5, y: .5 })
    emit(h.keyboard, 'keydown', { code: 'Escape' })
    expect(h.selection()).toEqual({ selectedKeyIds: [] })
  })
})

describe('hover Pointer interactions', () => {
  it('tracks Key, Group and background from Formal hit targets', () => {
    const h = setup()
    h.pointer('pointermove', { x: .5, y: .5 })
    expect(h.hover()).toEqual({ type: 'key', keyId: 'a' })
    h.pointer('pointermove', { x: .5, y: -.2 })
    expect(h.hover()).toEqual({ type: 'group', groupId: 'g' })
    h.pointer('pointermove', { x: 4, y: 4 })
    expect(h.hover()).toBeUndefined()
  })
  it('mouse and pen hover only with no pressed buttons', () => {
    const h = setup()
    h.pointer('pointermove', { x: .5, y: .5 }, { pointerType: 'pen', buttons: 0 })
    expect(h.hover()).toEqual({ type: 'key', keyId: 'a' })
    h.pointer('pointermove', { x: 1.5, y: .5 }, { pointerType: 'pen', buttons: 1 })
    expect(h.hover()).toEqual({ type: 'key', keyId: 'a' })
  })
  it('suppresses touch hover and clears on leave', () => {
    const h = setup()
    h.pointer('pointermove', { x: .5, y: .5 })
    h.pointer('pointermove', { x: 1.5, y: .5 }, { pointerType: 'touch', buttons: 0 })
    expect(h.hover()).toBeUndefined()
    h.pointer('pointermove', { x: .5, y: .5 })
    emit(h.svg, 'pointerleave')
    expect(h.hover()).toBeUndefined()
  })
  it('clears and suspends hover for an active viewport pan', () => {
    const h = setup()
    h.pointer('pointermove', { x: .5, y: .5 })
    h.pointer('pointerdown', { x: .5, y: .5 }, { button: 1 })
    expect(h.hover()).toBeUndefined()
    h.pointer('pointermove', { x: 1.5, y: .5 }, { button: 1, buttons: 4 })
    expect(h.hover()).toBeUndefined()
  })
})
