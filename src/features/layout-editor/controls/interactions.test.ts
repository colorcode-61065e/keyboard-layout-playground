import { describe, expect, it, vi } from 'vitest'
import { createHistory } from '../../../core/editor/history'
import { selectKeys } from '../../../core/editor/selectionState'
import type { SelectionState } from '../../../core/editor/selectionState'
import { addPoints, rotatePoint } from '../../../core/geometry/point'
import type { KeyGeometrySnapshot } from '../../../core/geometry/selection'
import { localToWorld } from '../../../core/geometry/transform'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { createDefaultViewport } from '../../../core/viewport/viewport'
import { applyGeometryCommit, redoGeometry, undoGeometry } from '../move/document'
import { attachEditorMoveInteractions } from '../move/interactions'
import { attachViewportInteractions } from '../viewport/interactions'
import { emit, matrix, testSvg } from '../viewport/testSvg'
import { computeEditorControlVisual } from './controlVisual'
import { attachEditorControlInteractions } from './interactions'
import type { ControlGestureAppearance } from './interactions'
import type { EditorControlTarget, EditorControlVisualModel, TransformMode } from './types'

function setup({ mode = 'resize', selected = ['a'], withMove = false }: {
  mode?: TransformMode; selected?: string[]; withMove?: boolean
} = {}) {
  const ctm = matrix(80, 0, 0, 80, 400, 240)
  const { svg, raw } = testSvg(ctm)
  const keyboard = new EventTarget()
  let layout = createDefaultLayout({ name: 'Control interactions' })
  const a = { ...createDefaultKey({ id: 'a', position: { x: -1, y: 0 }, primary: { width: 1, height: 1 } }), rotation: 15 }
  const b = createDefaultKey({ id: 'b', position: { x: 2, y: 0 }, primary: { width: 2, height: 1 },
    secondary: { offsetX: -.25, offsetY: 0, width: 2.25, height: .5 } })
  b.groupId = 'group'
  layout.keys = [a, b]
  layout.groups = [{ id: 'group', name: 'Group', color: '#6655AA' }]
  let selection: SelectionState = selectKeys(layout.keys, selected)
  let history = createHistory()
  let preview: readonly KeyGeometrySnapshot[] | undefined
  let frozen: EditorControlVisualModel | undefined
  let appearance: ControlGestureAppearance = { kind: 'idle', candidateValid: true }
  let controlHover: EditorControlTarget | undefined
  let hover: unknown
  let viewport = createDefaultViewport()
  let movePhase = 'idle'
  const controls = () => computeEditorControlVisual(layout, selection, mode, 'center', 80)
  const viewportDetach = attachViewportInteractions({ svg, keyboard: keyboard as unknown as Window,
    getState: () => viewport, getSize: () => ({ width: 800, height: 480 }),
    setState: next => { viewport = next }, setPanAppearance: vi.fn() })
  const controller = attachEditorControlInteractions({ svg, keyboard: keyboard as unknown as Window,
    getLayout: () => layout, getSelection: () => selection, getAnchor: () => 'center', getControls: controls,
    getHistory: () => history, isMoveBlocked: () => movePhase !== 'idle',
    setHover: next => { hover = next }, setPreview: next => { preview = next },
    setFrozenControls: next => { frozen = next }, setControlHover: next => { controlHover = next },
    setAppearance: next => { appearance = next },
    finishGesture: result => { const next = applyGeometryCommit(layout, history, result); layout = next.layout; history = next.history },
    undo: () => { const next = undoGeometry(layout, history); layout = next.layout; history = next.history },
    redo: () => { const next = redoGeometry(layout, history); layout = next.layout; history = next.history },
    isEditorFocused: () => true })
  const move = withMove ? attachEditorMoveInteractions({ svg, keyboard: keyboard as unknown as Window,
    getLayout: () => layout, getGroupAreas: () => [], getSelection: () => selection,
    setSelection: next => { selection = next }, setHover: next => { hover = next },
    setPreview: next => { preview = next }, finishGesture: result => {
      const next = applyGeometryCommit(layout, history, result); layout = next.layout; history = next.history
    }, setMovePhase: next => { movePhase = next }, isEditorFocused: () => true }) : undefined
  const pointer = (type: string, world: { x: number; y: number }, extras: Record<string, unknown> = {}) => emit(svg, type, {
    pointerId: 9, pointerType: 'mouse', isPrimary: true, button: 0,
    buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1,
    clientX: world.x * ctm.a + ctm.e, clientY: world.y * ctm.d + ctm.f, ...extras,
  })
  return { svg, raw, keyboard, controller, pointer, controls, layout: () => layout, selection: () => selection,
    history: () => history, preview: () => preview, frozen: () => frozen, appearance: () => appearance,
    controlHover: () => controlHover, hover: () => hover, viewport: () => viewport,
    moveState: () => move?.getState(), detach: () => { move?.detach(); controller.detach(); viewportDetach() } }
}

function rotationEnd(pivot: { x: number; y: number }, start: { x: number; y: number }, angle: number) {
  return addPoints(pivot, rotatePoint({ x: start.x - pivot.x, y: start.y - pivot.y }, angle))
}

describe('Rotation control gesture', () => {
  it('starts immediately, captures, previews without model mutation, and commits one single-Key entry', () => {
    const h = setup({ mode: 'rotate-individual' })
    const control = h.controls().rotationControls[0]
    const before = structuredClone(h.layout())
    h.pointer('pointerdown', control.handlePosition)
    expect(h.controller.getActive()?.runtime.session).toMatchObject({ kind: 'rotate-individual', referenceKeyId: 'a' })
    expect(h.raw.setPointerCapture).toHaveBeenCalledWith(9)
    expect(h.frozen()?.rotationControls).toHaveLength(1)
    h.pointer('pointermove', rotationEnd(control.pivot, control.handlePosition, 90))
    expect(h.layout()).toEqual(before)
    expect(h.preview()?.[0].rotation).toBeCloseTo(105, 10)
    h.pointer('pointerup', rotationEnd(control.pivot, control.handlePosition, 90))
    expect(h.layout().keys[0].rotation).toBeCloseTo(105, 10)
    expect(h.history().past).toHaveLength(1)
    expect(h.appearance().kind).toBe('idle')
    expect(h.raw.releasePointerCapture).toHaveBeenCalledWith(9)
  })

  it('uses the clicked middle Key as Rotation Reference and applies one delta to every individual pivot', () => {
    const h = setup({ mode: 'rotate-individual', selected: ['a', 'b'] })
    const controls = h.controls().rotationControls
    const reference = controls[1]
    const pivots = controls.map(item => item.pivot)
    h.pointer('pointerdown', reference.handlePosition)
    expect(h.controller.getActive()?.runtime.session).toMatchObject({ referenceKeyId: 'b', targetKeyIds: ['a', 'b'] })
    h.pointer('pointerup', rotationEnd(reference.pivot, reference.handlePosition, -90))
    expect(h.layout().keys.map(key => key.rotation)).toEqual([285, 270])
    h.layout().keys.forEach((key, index) => {
      const nextPivot = computeEditorControlVisual(h.layout(), selectKeys(h.layout().keys, [key.id]),
        'rotate-individual', 'center', 80).rotationControls[0].pivot
      expect(nextPivot.x).toBeCloseTo(pivots[index].x, 10)
      expect(nextPivot.y).toBeCloseTo(pivots[index].y, 10)
    })
    expect(h.history().past).toHaveLength(1)
  })

  it('rotates a Selection/Group rigidly about one World AABB pivot and recomputes final pointerup', () => {
    const h = setup({ mode: 'rotate-selection', selected: ['a', 'b'] })
    const control = h.controls().rotationControls[0]
    const beforeDistance = Math.hypot(h.layout().keys[0].position.x - h.layout().keys[1].position.x,
      h.layout().keys[0].position.y - h.layout().keys[1].position.y)
    h.pointer('pointerdown', control.handlePosition)
    h.pointer('pointermove', rotationEnd(control.pivot, control.handlePosition, 45))
    expect(h.preview()?.[0].rotation).toBeCloseTo(60, 10)
    h.pointer('pointerup', rotationEnd(control.pivot, control.handlePosition, 90))
    expect(h.layout().keys[0].rotation).toBeCloseTo(105, 10)
    expect(h.layout().keys[1].rotation).toBeCloseTo(90, 10)
    expect(Math.hypot(h.layout().keys[0].position.x - h.layout().keys[1].position.x,
      h.layout().keys[0].position.y - h.layout().keys[1].position.y)).toBeCloseTo(beforeDistance, 10)
    expect(h.history().past).toHaveLength(1)
  })

  it.each(['pointercancel', 'lostpointercapture', 'blur', 'escape'] as const)('%s cancels with Selection and History intact', reason => {
    const h = setup({ mode: 'rotate-individual', selected: ['a', 'b'] })
    const before = structuredClone(h.layout())
    const control = h.controls().rotationControls[0]
    h.pointer('pointerdown', control.handlePosition)
    h.pointer('pointermove', rotationEnd(control.pivot, control.handlePosition, 70))
    if (reason === 'escape') emit(h.keyboard, 'keydown', { code: 'Escape' })
    else if (reason === 'blur') emit(h.keyboard, 'blur')
    else h.pointer(reason, control.handlePosition)
    expect(h.layout()).toEqual(before)
    expect(h.preview()).toBeUndefined()
    expect(h.history().past).toHaveLength(0)
    expect(h.selection()).toEqual({ selectedKeyIds: ['a', 'b'], activeKeyId: 'a' })
  })

  it('treats pivot-near and unchanged endpoints as no-op History', () => {
    const h = setup({ mode: 'rotate-individual' })
    const control = h.controls().rotationControls[0]
    h.pointer('pointerdown', control.handlePosition)
    h.pointer('pointerup', control.pivot)
    expect(h.layout().keys[0].rotation).toBe(15)
    expect(h.history().past).toHaveLength(0)
  })
})

describe('Resize control gesture', () => {
  it('resizes a rotated Primary in Local axes, keeps Secondary/rotation, and makes one entry', () => {
    const h = setup({ mode: 'resize' })
    const control = h.controls().resizeHandles.find(item => item.target.handle === 'bottom-right')!
    const end = localToWorld({ x: 2, y: 1.5 }, h.layout().keys[0].position, h.layout().keys[0].rotation)
    h.pointer('pointerdown', control.position)
    h.pointer('pointerup', end)
    expect(h.layout().keys[0].shape.primary.width).toBeCloseTo(2, 10)
    expect(h.layout().keys[0].shape.primary.height).toBeCloseTo(1.5, 10)
    expect(h.layout().keys[0].rotation).toBe(15)
    expect(h.history().past).toHaveLength(1)
  })

  it('keeps last valid display while invalid, rolls back invalid pointerup, and creates no entry', () => {
    const h = setup({ mode: 'resize' })
    const key = h.layout().keys[0]
    const control = h.controls().resizeHandles.find(item => item.target.handle === 'right')!
    h.pointer('pointerdown', control.position)
    h.pointer('pointermove', localToWorld({ x: 2, y: .5 }, key.position, key.rotation))
    const valid = h.preview()
    h.pointer('pointermove', localToWorld({ x: -1, y: .5 }, key.position, key.rotation))
    expect(h.appearance()).toMatchObject({ kind: 'resize', candidateValid: false })
    expect(h.preview()).toEqual(valid)
    h.pointer('pointerup', localToWorld({ x: -1, y: .5 }, key.position, key.rotation))
    expect(h.layout().keys[0].shape.primary).toEqual({ width: 1, height: 1 })
    expect(h.history().past).toHaveLength(0)
  })

  it('recovers invalid to valid from the start snapshot and commits current pointer', () => {
    const h = setup({ mode: 'resize' })
    const key = h.layout().keys[0]
    const control = h.controls().resizeHandles.find(item => item.target.handle === 'left')!
    h.pointer('pointerdown', control.position)
    h.pointer('pointermove', localToWorld({ x: 2, y: .5 }, key.position, key.rotation))
    expect(h.appearance().candidateValid).toBe(false)
    h.pointer('pointermove', localToWorld({ x: -.5, y: .5 }, key.position, key.rotation))
    expect(h.appearance().candidateValid).toBe(true)
    h.pointer('pointerup', localToWorld({ x: -.75, y: .5 }, key.position, key.rotation))
    expect(h.layout().keys[0].shape.primary.width).toBeCloseTo(1.75, 10)
    expect(h.history().past).toHaveLength(1)
  })
})

describe('Control ownership and History shortcuts', () => {
  it.each(['rotate-individual', 'resize'] as const)('navigation-preempt rolls back %s and clears all transient control state', mode => {
    const h = setup({ mode })
    const before = structuredClone(h.layout())
    const point = mode === 'resize' ? h.controls().resizeHandles[4].position : h.controls().rotationControls[0].handlePosition
    h.pointer('pointerdown', point, { pointerType: 'touch' })
    h.pointer('pointermove', { x: point.x + 1, y: point.y + 1 }, { pointerType: 'touch' })
    expect(h.controller.getInteraction()).toMatchObject({ kind: 'control', isActive: true, pointerId: 9 })
    expect(h.controller.ownsPointer(9)).toBe(true)
    h.controller.cancel('navigation-preempt')
    expect(h.layout()).toEqual(before)
    expect(h.preview()).toBeUndefined()
    expect(h.frozen()).toBeUndefined()
    expect(h.controlHover()).toBeUndefined()
    expect(h.appearance().kind).toBe('idle')
    expect(h.history()).toEqual({ past: [], future: [] })
  })

  it('navigation-preempt rolls back an invalid Resize preview and preserves redo/history branches', () => {
    const h = setup({ mode: 'resize' })
    const before = structuredClone(h.layout())
    const key = h.layout().keys[0]
    const control = h.controls().resizeHandles.find(item => item.target.handle === 'right')!
    h.pointer('pointerdown', control.position, { pointerType: 'touch' })
    h.pointer('pointermove', localToWorld({ x: -1, y: .5 }, key.position, key.rotation), { pointerType: 'touch' })
    expect(h.appearance()).toMatchObject({ kind: 'resize', candidateValid: false })
    h.controller.cancel('navigation-preempt')
    expect(h.layout()).toEqual(before)
    expect(h.preview()).toBeUndefined()
    expect(h.frozen()).toBeUndefined()
    expect(h.appearance().kind).toBe('idle')
    expect(h.history()).toEqual({ past: [], future: [] })
  })

  it.each(['space', 'middle'] as const)('keeps %s pan above a control and never starts transform/move', mode => {
    const h = setup({ mode: 'resize', withMove: true })
    const handle = h.controls().resizeHandles[4].position
    const before = structuredClone(h.layout())
    if (mode === 'space') emit(h.keyboard, 'keydown', { code: 'Space' })
    h.pointer('pointerdown', handle, { button: mode === 'middle' ? 1 : 0 })
    h.pointer('pointermove', { x: handle.x + 1, y: handle.y + 1 }, { button: mode === 'middle' ? 1 : 0,
      buttons: mode === 'middle' ? 4 : 1 })
    h.pointer('pointerup', { x: handle.x + 1, y: handle.y + 1 }, { button: mode === 'middle' ? 1 : 0 })
    expect(h.controller.getActive()).toBeUndefined()
    expect(h.moveState()?.kind).toBe('idle')
    expect(h.layout()).toEqual(before)
    expect(h.viewport()).not.toEqual(createDefaultViewport())
  })

  it('keeps Control above Formal Key hit when a handle overlaps the Key boundary', () => {
    const h = setup({ mode: 'resize', withMove: true })
    const handle = h.controls().resizeHandles[4].position
    h.pointer('pointerdown', handle)
    expect(h.controller.getActive()?.target).toMatchObject({ type: 'resize-handle', handle: 'bottom-right' })
    expect(h.moveState()?.kind).toBe('idle')
    h.pointer('pointercancel', handle)
  })

  it('supports Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z and Ctrl+Y outside active gestures', () => {
    const h = setup({ mode: 'resize' })
    const control = h.controls().resizeHandles[4]
    h.pointer('pointerdown', control.position)
    h.pointer('pointerup', localToWorld({ x: 2, y: 2 }, h.layout().keys[0].position, 15))
    expect(h.history().past).toHaveLength(1)
    emit(h.keyboard, 'keydown', { code: 'KeyZ', ctrlKey: true })
    expect(h.layout().keys[0].shape.primary).toEqual({ width: 1, height: 1 })
    emit(h.keyboard, 'keydown', { code: 'KeyZ', metaKey: true, shiftKey: true })
    expect(h.layout().keys[0].shape.primary.width).toBeCloseTo(2, 10)
    emit(h.keyboard, 'keydown', { code: 'KeyZ', metaKey: true })
    emit(h.keyboard, 'keydown', { code: 'KeyY', ctrlKey: true })
    expect(h.layout().keys[0].shape.primary.width).toBeCloseTo(2, 10)
  })
})
