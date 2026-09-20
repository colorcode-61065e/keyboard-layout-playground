import { expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { selectKeys } from '../../../core/editor/selectionState'
import type { Bounds } from '../../../core/geometry/rect'
import { createHistory } from '../../../core/editor/history'
import { createDefaultViewport } from '../../../core/viewport/viewport'
import { attachEditorMoveInteractions } from '../move/interactions'
import { attachViewportInteractions } from '../viewport/interactions'
import { attachEditorControlInteractions } from '../controls/interactions'
import { computeEditorControlVisual } from '../controls/controlVisual'
import { emit, matrix, testSvg } from '../viewport/testSvg'

function setup(shift = false, scale = 64) {
  const { svg, raw } = testSvg(matrix(scale, 0, 0, scale, 400, 240))
  const keyboard = new EventTarget()
  const layout = createDefaultLayout({ name: 'Marquee' })
  layout.keys = [0, 2, 5].map((x, i) => createDefaultKey({ id: ['a', 'b', 'c'][i],
    position: { x, y: 0 }, primary: { width: 1, height: 1 } }))
  layout.keys[2].groupId = 'group'
  let selection = selectKeys(layout.keys, ['b'])
  let bounds: Bounds | undefined
  const history = createHistory()
  const finishGesture = vi.fn()
  const preview = vi.fn()
  let viewport = createDefaultViewport()
  const detachViewport = attachViewportInteractions({ svg, keyboard: keyboard as unknown as Window,
    getState: () => viewport, getSize: () => ({ width: 800, height: 500 }),
    setState: value => { viewport = value }, setPanAppearance: vi.fn() })
  const controls = attachEditorControlInteractions({ svg, keyboard: keyboard as unknown as Window,
    getLayout: () => layout, getSelection: () => selection, getAnchor: () => 'center',
    getControls: () => computeEditorControlVisual(layout, selection, 'resize', 'center', scale),
    getHistory: () => history, isMoveBlocked: () => controller.getState().kind !== 'idle',
    setHover: vi.fn(), setPreview: preview, setFrozenControls: vi.fn(), setControlHover: vi.fn(),
    setAppearance: vi.fn(), finishGesture, undo: vi.fn(), redo: vi.fn(), isEditorFocused: () => true })
  const controller = attachEditorMoveInteractions({ svg, keyboard: keyboard as unknown as Window,
    getLayout: () => layout, getGroupAreas: () => [{ groupId: 'group', bounds: { x: 4.8, y: -.3, width: 1.4, height: 1.6 } }],
    getSelection: () => selection, setSelection: value => { selection = value }, setHover: vi.fn(),
    setPreview: preview, finishGesture, setMarqueeBounds: value => { bounds = value }, isEditorFocused: () => true })
  const pointer = (type: string, x: number, y: number, extras: Record<string, unknown> = {}) =>
    emit(svg, type, { pointerId: 1, pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1,
      isPrimary: true, shiftKey: shift, clientX: 400 + x * scale, clientY: 240 + y * scale, ...extras })
  return { svg, raw, keyboard, layout, history, controller, controls, pointer, finishGesture, preview,
    selection: () => selection, bounds: () => bounds, viewport: () => viewport,
    detach: () => { controller.detach(); controls.detach(); detachViewport() } }
}
it.each([false, true])('preserves Selection until a below-threshold background click ends (shift=%s)', shift => {
  const h = setup(shift)
  h.pointer('pointerdown', -1, -1)
  expect(h.controller.getState().kind).toBe('pending-marquee')
  expect(h.selection().selectedKeyIds).toEqual(['b'])
  h.pointer('pointermove', -.95, -1)
  expect(h.bounds()).toBeUndefined()
  h.pointer('pointerup', -.95, -1)
  expect(h.selection().selectedKeyIds).toEqual(shift ? ['b'] : [])
  expect(h.history.past).toHaveLength(0)
})
it.each([['mouse', 4], ['pen', 4], ['touch', 8]] as const)('reaches the %s threshold at %s screen px', (pointerType, threshold) => {
  const h = setup()
  h.pointer('pointerdown', -1, -1, { pointerType })
  h.pointer('pointermove', -1 + (threshold - .5) / 64, -1, { pointerType })
  expect(h.controller.getState().kind).toBe('pending-marquee')
  h.pointer('pointermove', -1 + threshold / 64, -1, { pointerType })
  expect(h.controller.getState().kind).toBe('active-marquee')
  expect(h.bounds()).toBeDefined()
  h.detach()
})
it.each([false, true])('replaces / unions Selection with model-order Active Key (shift=%s)', shift => {
  const h = setup(shift)
  const before = structuredClone(h.layout)
  h.pointer('pointerdown', -1, -1)
  h.pointer('pointermove', .5, .5)
  expect(h.selection()).toEqual({ selectedKeyIds: shift ? ['a', 'b'] : ['a'], activeKeyId: 'a' })
  expect(h.raw.hasPointerCapture(1)).toBe(true)
  h.pointer('pointerup', .5, .5)
  expect(h.bounds()).toBeUndefined()
  expect(h.raw.hasPointerCapture(1)).toBe(false)
  expect(h.layout).toEqual(before)
  expect(h.history.past).toHaveLength(0)
  expect(h.finishGesture).not.toHaveBeenCalled()
  expect(h.preview).not.toHaveBeenCalled()
})
it('recomputes from start and the final pointerup, including a drag with no move event', () => {
  const h = setup()
  h.pointer('pointerdown', -1, -1)
  h.pointer('pointermove', 3.5, 1.5)
  expect(h.selection().selectedKeyIds).toEqual(['a', 'b'])
  h.pointer('pointerup', .5, .5)
  expect(h.selection().selectedKeyIds).toEqual(['a'])
  h.pointer('pointerdown', -1, -1)
  h.pointer('pointerup', 3.5, 1.5)
  expect(h.selection().selectedKeyIds).toEqual(['a', 'b'])
})
it.each([false, true])('handles empty marquee (shift=%s)', shift => {
  const h = setup(shift)
  h.pointer('pointerdown', -3, -3)
  h.pointer('pointerup', -2, -2)
  expect(h.selection().selectedKeyIds).toEqual(shift ? ['b'] : [])
})
it.each(['Escape', 'pointercancel', 'lostpointercapture', 'blur'])('rolls back on %s', kind => {
  const h = setup()
  h.pointer('pointerdown', -1, -1)
  h.pointer('pointermove', .5, .5)
  if (kind === 'Escape') emit(h.keyboard, 'keydown', { code: 'Escape' })
  else if (kind === 'blur') emit(h.keyboard, 'blur')
  else h.pointer(kind, .5, .5)
  expect(h.selection()).toEqual({ selectedKeyIds: ['b'], activeKeyId: 'b' })
  expect(h.controller.getState().kind).toBe('idle')
  expect(h.bounds()).toBeUndefined()
  expect(h.history.past).toHaveLength(0)
})
it.each([['pending-marquee', false], ['active-marquee', true]] as const)('navigation-preempt rolls back %s Selection and bounds', (_phase, active) => {
  const h = setup()
  const before = structuredClone(h.layout)
  h.pointer('pointerdown', -1, -1, { pointerType: 'touch' })
  if (active) h.pointer('pointermove', .5, .5, { pointerType: 'touch' })
  expect(h.controller.getInteraction()).toMatchObject({ kind: 'marquee', isActive: active, isPending: !active })
  h.controller.cancel('navigation-preempt')
  expect(h.selection()).toEqual({ selectedKeyIds: ['b'], activeKeyId: 'b' })
  expect(h.bounds()).toBeUndefined()
  expect(h.layout).toEqual(before)
  expect(h.history).toEqual({ past: [], future: [] })
})
it.each([16, 128])('uses the existing translated/scaled CTM at %s px/u', scale => {
  const h = setup(false, scale)
  h.pointer('pointerdown', -1, -1)
  h.pointer('pointerup', .5, .5)
  expect(h.selection().selectedKeyIds).toEqual(['a'])
})
it.each(['middle', 'space'])('gives %s Pan priority and creates no marquee', kind => {
  const h = setup()
  if (kind === 'space') emit(h.keyboard, 'keydown', { code: 'Space' })
  h.pointer('pointerdown', -1, -1, { button: kind === 'middle' ? 1 : 0 })
  h.pointer('pointermove', 1, 1)
  expect(h.controller.getState().kind).toBe('idle')
  expect(h.bounds()).toBeUndefined()
  expect(h.selection().selectedKeyIds).toEqual(['b'])
  h.pointer('pointerup', 1, 1)
})
it('keeps Key Move, Group Move and Control ownership above Background', () => {
  const key = setup()
  key.pointer('pointerdown', .5, .5)
  key.pointer('pointermove', .8, .8)
  expect(key.controller.getState().kind).toBe('active')
  expect(key.bounds()).toBeUndefined()
  key.detach()
  const group = setup()
  group.pointer('pointerdown', 4.9, -.2)
  group.pointer('pointermove', 5.3, -.2)
  expect(group.controller.getState()).toMatchObject({ kind: 'active', pending: { target: { type: 'group' } } })
  expect(group.bounds()).toBeUndefined()
  group.detach()
  const controls = setup()
  controls.pointer('pointerdown', 2, 0)
  expect(controls.controls.getActive()).toBeDefined()
  expect(controls.controller.getState().kind).toBe('idle')
  expect(controls.bounds()).toBeUndefined()
  controls.detach()
})
it('ignores other pointers and never starts Move during marquee', () => {
  const h = setup()
  h.pointer('pointerdown', -1, -1)
  h.pointer('pointermove', .5, .5)
  h.pointer('pointerdown', 2.5, .5, { pointerId: 2 })
  h.pointer('pointercancel', 2.5, .5, { pointerId: 2 })
  expect(h.controller.getState().kind).toBe('active-marquee')
  h.detach()
  expect(h.selection().selectedKeyIds).toEqual(['b'])
})
