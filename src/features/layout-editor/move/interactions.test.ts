import { describe, expect, it, vi } from 'vitest'
import { createHistory } from '../../../core/editor/history'
import { selectKeys } from '../../../core/editor/selectionState'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { KeyGeometrySnapshot } from '../../../core/geometry/selection'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { createDefaultViewport } from '../../../core/viewport/viewport'
import { attachViewportInteractions } from '../viewport/interactions'
import { emit, matrix, testSvg } from '../viewport/testSvg'
import { applyMoveCommit } from './document'
import { attachEditorMoveInteractions } from './interactions'
import type { MoveSnapFeedback } from './interactions'

function setup(options: { selected?: string[]; ctm?: ReturnType<typeof matrix>; snapMode?: 'free' | 'grid' | 'relative-grid'; grid?: { x: number; y: number }; multiSelect?: boolean
  onKeyTap?: (tap: { keyId: string; pointerType: string; wasSelected: boolean }) => void } = {}) {
  const ctm = options.ctm ?? matrix(64, 0, 0, 64, 400, 240)
  const { svg, raw } = testSvg(ctm)
  const keyboard = new EventTarget()
  let layout = createDefaultLayout({ name: 'Move interactions' })
  const a = createDefaultKey({ id: 'a', position: { x: -1, y: 0 }, primary: { width: 1, height: 1 } })
  let b = createDefaultKey({ id: 'b', position: { x: 1.137, y: 0 }, primary: { width: 1, height: 1 } })
  b = { ...b, rotation: 15 }
  b.groupId = 'g'
  const c = createDefaultKey({ id: 'c', position: { x: 3, y: 0 }, primary: { width: 1.25, height: 2 },
    secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 } })
  c.groupId = 'g'
  const adjacent = createDefaultKey({ id: 'adjacent', position: { x: 7, y: 0 }, primary: { width: 1, height: 1 } })
  layout.keys = [a, b, c, adjacent]
  layout.groups = [{ id: 'g', name: 'Group', color: '#6655AA' }]
  layout.editor.snapMode = options.snapMode ?? 'free'
  layout.editor.gridSpacing = options.grid ?? { x: .25, y: .25 }
  const groupAreas = [{ groupId: 'g', bounds: { x: .8, y: -.5, width: 3.7, height: 2.8 } }]
  let selection: SelectionState = selectKeys(layout.keys, options.selected ?? [])
  let preview: readonly KeyGeometrySnapshot[] | undefined
  let snapFeedback: MoveSnapFeedback | undefined
  let history = createHistory()
  let hover: unknown
  let viewport = createDefaultViewport()
  const phases: string[] = []
  const detachViewport = attachViewportInteractions({ svg, keyboard: keyboard as unknown as Window,
    getState: () => viewport, getSize: () => ({ width: 800, height: 480 }),
    setState: next => { viewport = next }, setPanAppearance: vi.fn() })
  const controller = attachEditorMoveInteractions({ svg, keyboard: keyboard as unknown as Window,
    getLayout: () => layout, getGroupAreas: () => groupAreas, getSelection: () => selection,
    setSelection: next => { selection = next }, setHover: next => { hover = next },
    setPreview: next => { preview = next }, setSnapFeedback: next => { snapFeedback = next }, setMovePhase: phase => phases.push(phase),
    getMultiSelectMode: () => options.multiSelect ?? false, onKeyTap: options.onKeyTap,
    finishGesture: result => { const next = applyMoveCommit(layout, history, result); layout = next.layout; history = next.history },
    isEditorFocused: () => true })
  const pointer = (type: string, world: { x: number; y: number }, extras: Record<string, unknown> = {}) =>
    emit(svg, type, { pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0,
      buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1,
      clientX: ctm.a * world.x + ctm.c * world.y + ctm.e,
      clientY: ctm.b * world.x + ctm.d * world.y + ctm.f, ...extras })
  return { svg, raw, keyboard, controller, pointer, phases, layout: () => layout, selection: () => selection,
    preview: () => preview, snappedCorner: () => snapFeedback?.corner, anchorKeyId: () => snapFeedback?.anchorKeyId, history: () => history, hover: () => hover, viewport: () => viewport,
    detach: () => { controller.detach(); detachViewport() } }
}

describe('key taps reported to the page', () => {
  const touch = { pointerType: 'touch' }
  it('reports a finger tap on a key, saying whether it was already selected', () => {
    const onKeyTap = vi.fn()
    const h = setup({ selected: ['a'], onKeyTap })
    h.pointer('pointerdown', { x: -.5, y: .5 }, touch)
    h.pointer('pointerup', { x: -.5, y: .5 }, touch)
    h.pointer('pointerdown', { x: 7.5, y: .5 }, touch)
    h.pointer('pointerup', { x: 7.5, y: .5 }, touch)
    expect(onKeyTap.mock.calls).toEqual([[{ keyId: 'a', pointerType: 'touch', wasSelected: true }],
      [{ keyId: 'adjacent', pointerType: 'touch', wasSelected: false }]])
  })

  it('reports no tap when the finger drags the key', () => {
    const onKeyTap = vi.fn()
    const h = setup({ selected: ['a'], onKeyTap })
    h.pointer('pointerdown', { x: -.5, y: .5 }, touch)
    h.pointer('pointermove', { x: .5, y: .5 }, touch)
    h.pointer('pointerup', { x: .5, y: .5 }, touch)
    expect(onKeyTap).not.toHaveBeenCalled()
    expect(h.layout().keys.find(key => key.id === 'a')!.position.x).toBe(0)
  })

  it('reports no tap with the Multi-select tool, which still toggles the key', () => {
    const onKeyTap = vi.fn()
    const h = setup({ selected: ['a', 'adjacent'], multiSelect: true, onKeyTap })
    h.pointer('pointerdown', { x: -.5, y: .5 }, touch)
    h.pointer('pointerup', { x: -.5, y: .5 }, touch)
    expect(onKeyTap).not.toHaveBeenCalled()
    expect(h.selection().selectedKeyIds).toEqual(['adjacent'])
  })
})

describe('mark on the corner that is on the grid', () => {
  it.each(['pointerup', 'pointercancel', 'Escape', 'blur'] as const)('follows a grid move and goes away on %s', end => {
    const h = setup({ snapMode: 'grid', grid: { x: .75, y: .75 } })
    h.pointer('pointerdown', { x: -.5, y: .5 })
    expect(h.snappedCorner()).toBeUndefined()
    h.pointer('pointermove', { x: -.25, y: .5 })
    expect(h.snappedCorner()).toEqual({ x: -.75, y: 0 })
    // The left side is 0.35u from the grid here, and the right side 0.15u.
    h.pointer('pointermove', { x: .1, y: .5 })
    expect(h.snappedCorner()).toEqual({ x: .75, y: 0 })
    expect(h.preview()?.[0].position).toEqual({ x: -.25, y: 0 })
    if (end === 'blur') h.keyboard.dispatchEvent(new Event('blur'))
    else if (end === 'Escape') h.keyboard.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code: 'Escape' }))
    else h.pointer(end, { x: .1, y: .5 })
    expect(h.snappedCorner()).toBeUndefined()
  })
  it.each(['free', 'relative-grid'] as const)('is not shown in %s mode', snapMode => {
    const h = setup({ snapMode })
    h.pointer('pointerdown', { x: -.5, y: .5 })
    h.pointer('pointermove', { x: .3, y: .5 })
    expect(h.preview()).toBeDefined()
    expect(h.snappedCorner()).toBeUndefined()
    expect(h.anchorKeyId()).toBeUndefined()
  })
  it.each(['pointerup', 'pointercancel', 'Escape', 'blur'] as const)('names the dragged key, not the active one, until %s', end => {
    const h = setup({ snapMode: 'grid', selected: ['a', 'adjacent'] })
    const active = h.selection().activeKeyId
    const dragged = active === 'a' ? { id: 'adjacent', x: 7.5 } : { id: 'a', x: -.5 }
    h.pointer('pointerdown', { x: dragged.x, y: .5 })
    expect(h.anchorKeyId()).toBeUndefined()
    h.pointer('pointermove', { x: dragged.x + .5, y: .5 })
    expect(h.anchorKeyId()).toBe(dragged.id)
    expect(h.selection().activeKeyId).toBe(active)
    expect(active).not.toBe(dragged.id)
    if (end === 'blur') h.keyboard.dispatchEvent(new Event('blur'))
    else if (end === 'Escape') h.keyboard.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code: 'Escape' }))
    else h.pointer(end, { x: dragged.x + .5, y: .5 })
    expect(h.anchorKeyId()).toBeUndefined()
  })
  it('names the active key when a group is dragged by its label', () => {
    const h = setup({ snapMode: 'grid' })
    h.pointer('pointerdown', { x: .9, y: -.4 })
    h.pointer('pointermove', { x: 1.4, y: -.4 })
    expect(h.anchorKeyId()).toBe(h.selection().activeKeyId)
    expect(['b', 'c']).toContain(h.anchorKeyId())
  })
})

describe('Phase 14C Multi-select Mode', () => {
  it('adds and toggles Keys on pointerup without changing geometry or History', () => {
    const h = setup({ selected: ['a'], multiSelect: true })
    const before = structuredClone(h.layout())
    h.pointer('pointerdown', { x: 1.4, y: .4 }, { pointerType: 'touch' })
    expect(h.selection().selectedKeyIds).toEqual(['a'])
    h.pointer('pointerup', { x: 1.4, y: .4 }, { pointerType: 'touch' })
    expect(h.selection()).toEqual({ selectedKeyIds: ['a', 'b'], activeKeyId: 'b' })
    h.pointer('pointerdown', { x: 1.4, y: .4 }, { pointerType: 'touch' })
    h.pointer('pointerup', { x: 1.4, y: .4 }, { pointerType: 'touch' })
    expect(h.selection()).toEqual({ selectedKeyIds: ['a'], activeKeyId: 'a' })
    expect(h.layout()).toEqual(before)
    expect(h.history()).toEqual({ past: [], future: [] })
  })

  it('adds and toggles a Group through the shared selection command', () => {
    const h = setup({ selected: ['a'], multiSelect: true })
    h.pointer('pointerdown', { x: 2, y: -.25 }, { pointerType: 'touch' })
    h.pointer('pointerup', { x: 2, y: -.25 }, { pointerType: 'touch' })
    expect(h.selection()).toEqual({ selectedKeyIds: ['a', 'b', 'c'], activeKeyId: 'a' })
    h.pointer('pointerdown', { x: 2, y: -.25 }, { pointerType: 'touch' })
    h.pointer('pointerup', { x: 2, y: -.25 }, { pointerType: 'touch' })
    expect(h.selection()).toEqual({ selectedKeyIds: ['a'], activeKeyId: 'a' })
  })

  it.each(['key', 'group'] as const)('suppresses %s Move after the touch threshold', target => {
    const h = setup({ selected: ['a'], multiSelect: true })
    const before = structuredClone(h.layout())
    const start = target === 'key' ? { x: 1.4, y: .4 } : { x: 2, y: -.25 }
    h.pointer('pointerdown', start, { pointerType: 'touch' })
    h.pointer('pointermove', { x: start.x + 1, y: start.y + 1 }, { pointerType: 'touch' })
    expect(h.controller.getState()).toMatchObject({ kind: 'pending', selectionOnly: true, thresholdExceeded: true })
    h.pointer('pointerup', { x: start.x + 1.2, y: start.y + 1.2 }, { pointerType: 'touch' })
    expect(h.layout()).toEqual(before)
    expect(h.selection()).toEqual({ selectedKeyIds: ['a'], activeKeyId: 'a' })
    expect(h.preview()).toBeUndefined()
    expect(h.history()).toEqual({ past: [], future: [] })
  })

  it('adds an active Marquee but a background tap still clears', () => {
    const h = setup({ selected: ['adjacent'], multiSelect: true })
    h.pointer('pointerdown', { x: -2, y: -1 }, { pointerType: 'touch' })
    h.pointer('pointermove', { x: 4.5, y: 2.5 }, { pointerType: 'touch' })
    h.pointer('pointerup', { x: 4.5, y: 2.5 }, { pointerType: 'touch' })
    expect(h.selection().selectedKeyIds).toEqual(['a', 'b', 'c', 'adjacent'])
    h.pointer('pointerdown', { x: 10, y: 8 }, { pointerType: 'touch' })
    h.pointer('pointerup', { x: 10, y: 8 }, { pointerType: 'touch' })
    expect(h.selection().selectedKeyIds).toEqual([])
  })

  it('does not re-evaluate a pending tap after navigation preemption', () => {
    const h = setup({ selected: ['a'], multiSelect: true })
    h.pointer('pointerdown', { x: 1.4, y: .4 }, { pointerType: 'touch' })
    expect(h.controller.cancel('navigation-preempt')).toBe(true)
    h.pointer('pointerup', { x: 1.4, y: .4 }, { pointerType: 'touch' })
    expect(h.selection()).toEqual({ selectedKeyIds: ['a'], activeKeyId: 'a' })
    expect(h.history()).toEqual({ past: [], future: [] })
  })
})

describe('Phase 9B click / drag intent', () => {
  it('keeps A B C pending, collapses to clicked B only on below-threshold pointerup', () => {
    const h = setup({ selected: ['a', 'b', 'c'] })
    h.pointer('pointerdown', { x: 1.4, y: .4 })
    expect(h.controller.getState()).toMatchObject({ kind: 'pending', targetKeyIds: ['a', 'b', 'c'], anchorKeyId: 'b' })
    expect(h.selection()).toEqual({ selectedKeyIds: ['a', 'b', 'c'], activeKeyId: 'a' })
    h.pointer('pointerup', { x: 1.45, y: .4 })
    expect(h.selection()).toEqual({ selectedKeyIds: ['b'], activeKeyId: 'b' })
    expect(h.history().past).toHaveLength(0)
  })

  it('moves the whole existing selection from the original down point with clicked B as Anchor', () => {
    const h = setup({ selected: ['a', 'b', 'c'] })
    const before = structuredClone(h.layout())
    h.pointer('pointerdown', { x: 1.4, y: .4 })
    h.pointer('pointermove', { x: 2.4, y: -.1 })
    expect(h.controller.getState()).toMatchObject({ kind: 'active', pending: { anchorKeyId: 'b', targetKeyIds: ['a', 'b', 'c'] } })
    expect(h.layout()).toEqual(before)
    h.preview()?.forEach((key, index) => {
      expect(key.position.x).toBeCloseTo([0, 2.137, 4][index], 12)
      expect(key.position.y).toBeCloseTo(-.5, 12)
    })
    expect(h.raw.setPointerCapture).toHaveBeenCalledWith(7)
    h.pointer('pointerup', { x: 2.9, y: -.6 })
    h.layout().keys.slice(0, 3).forEach((key, index) => {
      expect(key.position.x).toBeCloseTo([.5, 2.637, 4.5][index], 12)
      expect(key.position.y).toBeCloseTo(-1, 12)
    })
    expect(h.layout().keys[3].position).toEqual({ x: 7, y: 0 })
    expect(h.layout().keys[1].rotation).toBe(15)
    expect(h.layout().keys[2].shape.secondary).toEqual(before.keys[2].shape.secondary)
    expect(h.history().past).toHaveLength(1)
    expect(h.selection()).toEqual({ selectedKeyIds: ['a', 'b', 'c'], activeKeyId: 'a' })
  })

  it('selects and drags an unselected Key, and drags a single selected Key', () => {
    const h = setup({ selected: ['a'] })
    h.pointer('pointerdown', { x: 1.4, y: .4 })
    expect(h.selection()).toEqual({ selectedKeyIds: ['b'], activeKeyId: 'b' })
    h.pointer('pointerup', { x: 2.4, y: .4 })
    expect(h.layout().keys[1].position.x).toBeCloseTo(2.137, 12)
    h.pointer('pointerdown', { x: 2.4, y: .4 })
    h.pointer('pointerup', { x: 2.9, y: .4 })
    expect(h.layout().keys[1].position.x).toBeCloseTo(2.637, 12)
    expect(h.history().past).toHaveLength(2)
  })

  it('selects Group decoration and moves all members with the active/model-first Key as Anchor', () => {
    const h = setup({ selected: ['a'] })
    h.pointer('pointerdown', { x: 2, y: -.25 })
    expect(h.selection()).toEqual({ selectedKeyIds: ['b', 'c'], activeKeyId: 'b' })
    expect(h.controller.getState()).toMatchObject({ kind: 'pending', anchorKeyId: 'b', targetKeyIds: ['b', 'c'] })
    h.pointer('pointerup', { x: 3, y: -.25 })
    expect(h.layout().keys.map(key => key.position.x)).toEqual([-1, 2.137, 4, 7])
    expect(h.history().past).toHaveLength(1)
  })

  it('runs Shift selection commands only and never creates a move candidate', () => {
    const h = setup({ selected: ['a'] })
    h.pointer('pointerdown', { x: 1.4, y: .4 }, { shiftKey: true })
    h.pointer('pointermove', { x: 3, y: 2 }, { shiftKey: true })
    h.pointer('pointerup', { x: 3, y: 2 }, { shiftKey: true })
    expect(h.selection()).toEqual({ selectedKeyIds: ['a', 'b'], activeKeyId: 'b' })
    expect(h.controller.getState().kind).toBe('idle')
    expect(h.history().past).toHaveLength(0)
    h.pointer('pointerdown', { x: 2, y: -.25 }, { shiftKey: true })
    expect(h.selection()).toEqual({ selectedKeyIds: ['a', 'b', 'c'], activeKeyId: 'a' })
    expect(h.controller.getState().kind).toBe('idle')
  })

  it('clears on background down and never turns background drag into Move or marquee', () => {
    const h = setup({ selected: ['a', 'b'] })
    h.pointer('pointerdown', { x: 10, y: 8 })
    h.pointer('pointermove', { x: 12, y: 10 })
    h.pointer('pointerup', { x: 12, y: 10 })
    expect(h.selection()).toEqual({ selectedKeyIds: [] })
    expect(h.controller.getState().kind).toBe('idle')
    expect(h.preview()).toBeUndefined()
    expect(h.history().past).toHaveLength(0)
  })
})

describe('Phase 9B pointer lifecycle and ownership', () => {
  it('navigation-preempt cancels Pending Move and restores the pointer-down Selection snapshot', () => {
    const h = setup({ selected: ['a'] })
    const before = structuredClone(h.layout())
    h.pointer('pointerdown', { x: 1.4, y: .4 }, { pointerType: 'touch' })
    expect(h.selection()).toEqual({ selectedKeyIds: ['b'], activeKeyId: 'b' })
    expect(h.controller.getInteraction()).toMatchObject({ kind: 'move', isPending: true, pointerId: 7 })
    expect(h.controller.cancel('navigation-preempt')).toBe(true)
    expect(h.selection()).toEqual({ selectedKeyIds: ['a'], activeKeyId: 'a' })
    expect(h.layout()).toEqual(before)
    expect(h.preview()).toBeUndefined()
    expect(h.history().past).toHaveLength(0)
  })

  it('navigation-preempt cancels Active Move from its start snapshot and keeps an existing Selection', () => {
    const h = setup({ selected: ['a', 'b'] })
    const before = structuredClone(h.layout())
    h.pointer('pointerdown', { x: 1.4, y: .4 }, { pointerType: 'touch' })
    h.pointer('pointermove', { x: 2.4, y: .4 }, { pointerType: 'touch' })
    expect(h.preview()).toBeDefined()
    expect(h.controller.ownsPointer(7)).toBe(true)
    h.controller.cancel('navigation-preempt')
    expect(h.selection()).toEqual({ selectedKeyIds: ['a', 'b'], activeKeyId: 'a' })
    expect(h.layout()).toEqual(before)
    expect(h.preview()).toBeUndefined()
    expect(h.history()).toEqual({ past: [], future: [] })
  })

  it('keeps the existing pointercancel Selection contract distinct from navigation preemption', () => {
    const h = setup({ selected: ['a'] })
    h.pointer('pointerdown', { x: 1.4, y: .4 }, { pointerType: 'touch' })
    h.pointer('pointercancel', { x: 1.4, y: .4 }, { pointerType: 'touch' })
    expect(h.selection()).toEqual({ selectedKeyIds: ['b'], activeKeyId: 'b' })
  })

  it.each(['middle', 'space'])('%s pan owns the pointer and leaves Selection and Formal Geometry unchanged', mode => {
    const h = setup({ selected: ['a', 'b'] })
    const before = structuredClone(h.layout())
    if (mode === 'space') emit(h.keyboard, 'keydown', { code: 'Space' })
    h.pointer('pointerdown', { x: 1.4, y: .4 }, { button: mode === 'middle' ? 1 : 0 })
    h.pointer('pointermove', { x: 3, y: 2 }, { button: mode === 'middle' ? 1 : 0, buttons: mode === 'middle' ? 4 : 1 })
    h.pointer('pointerup', { x: 3, y: 2 }, { button: mode === 'middle' ? 1 : 0, buttons: 0 })
    expect(h.controller.getState().kind).toBe('idle')
    expect(h.selection()).toEqual({ selectedKeyIds: ['a', 'b'], activeKeyId: 'a' })
    expect(h.layout()).toEqual(before)
    expect(h.history().past).toHaveLength(0)
    expect(h.viewport()).not.toEqual(createDefaultViewport())
  })

  it.each(['pointercancel', 'lostpointercapture', 'blur', 'escape'] as const)('%s cancels preview with no document/history change', reason => {
    const h = setup({ selected: ['a', 'b'] })
    const before = structuredClone(h.layout())
    h.pointer('pointerdown', { x: 1.4, y: .4 })
    h.pointer('pointermove', { x: 2.4, y: .4 })
    expect(h.preview()).toBeDefined()
    if (reason === 'escape') emit(h.keyboard, 'keydown', { code: 'Escape' })
    else if (reason === 'blur') emit(h.keyboard, 'blur')
    else h.pointer(reason, { x: 2.4, y: .4 })
    expect(h.controller.getState().kind).toBe('idle')
    expect(h.preview()).toBeUndefined()
    expect(h.layout()).toEqual(before)
    expect(h.history().past).toHaveLength(0)
    expect(h.selection()).toEqual({ selectedKeyIds: ['a', 'b'], activeKeyId: 'a' })
  })

  it('pointercancel while Pending suppresses both click intent and History', () => {
    const h = setup({ selected: ['a', 'b', 'c'] })
    h.pointer('pointerdown', { x: 1.4, y: .4 })
    h.pointer('pointercancel', { x: 1.4, y: .4 })
    expect(h.selection()).toEqual({ selectedKeyIds: ['a', 'b', 'c'], activeKeyId: 'a' })
    expect(h.controller.getState().kind).toBe('idle')
    expect(h.raw.setPointerCapture).not.toHaveBeenCalled()
    expect(h.history().past).toHaveLength(0)
  })

  it('recomputes final geometry at pointerup, suspends hover, then resolves it again', () => {
    const h = setup({ selected: ['b'] })
    h.pointer('pointermove', { x: 1.4, y: .4 }, { buttons: 0 })
    expect(h.hover()).toEqual({ type: 'key', keyId: 'b' })
    h.pointer('pointerdown', { x: 1.4, y: .4 })
    h.pointer('pointermove', { x: 2.4, y: .4 })
    expect(h.hover()).toBeUndefined()
    expect(h.preview()?.[0].position.x).toBeCloseTo(2.137, 12)
    h.pointer('pointerup', { x: 5.4, y: .4 })
    expect(h.layout().keys[1].position.x).toBeCloseTo(5.137, 12)
    expect(h.hover()).toEqual({ type: 'key', keyId: 'b' })
    expect(h.raw.releasePointerCapture).toHaveBeenCalledWith(7)
  })

  it('uses touch 8px and mouse/pen 4px thresholds in screen space at arbitrary zoom/pan', () => {
    const h = setup({ selected: ['b'], ctm: matrix(128, 0, 0, 128, -320, 96) })
    h.pointer('pointerdown', { x: 1.4, y: .4 }, { pointerType: 'touch' })
    h.pointer('pointermove', { x: 1.45, y: .4 }, { pointerType: 'touch' })
    expect(h.controller.getState().kind).toBe('pending')
    h.pointer('pointermove', { x: 1.465, y: .4 }, { pointerType: 'touch' })
    expect(h.controller.getState().kind).toBe('active')
    h.pointer('pointercancel', { x: 1.465, y: .4 }, { pointerType: 'touch' })
  })

  it.each([['pen', .08], ['touch', .14]] as const)('%s uses the unified Move commit path', (pointerType, delta) => {
    const h = setup({ selected: ['b'] })
    h.pointer('pointerdown', { x: 1.4, y: .4 }, { pointerType })
    h.pointer('pointerup', { x: 1.4 + delta, y: .4 }, { pointerType })
    expect(h.history().past).toHaveLength(1)
    expect(h.layout().keys[1].position.x).toBeCloseTo(1.137 + delta, 12)
    expect(h.hover()).toEqual(pointerType === 'touch' ? undefined : { type: 'key', keyId: 'b' })
  })

  it('creates no History entry when grid or relative-grid snaps applied translation to zero', () => {
    for (const snapMode of ['grid', 'relative-grid'] as const) {
      const h = setup({ selected: ['a'], snapMode, grid: { x: .25, y: .25 } })
      h.pointer('pointerdown', { x: -.6, y: .4 })
      h.pointer('pointerup', { x: -.53, y: .4 })
      expect(h.history().past).toHaveLength(0)
    }
  })
})
