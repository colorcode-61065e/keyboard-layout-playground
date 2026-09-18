import { describe, expect, it, vi } from 'vitest'
import { createHistory } from '../../../core/editor/history'
import { selectKeys } from '../../../core/editor/selectionState'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { createDefaultViewport } from '../../../core/viewport/viewport'
import { computeEditorControlVisual } from '../controls/controlVisual'
import { attachEditorControlInteractions } from '../controls/interactions'
import { attachEditorMoveInteractions } from '../move/interactions'
import { attachViewportInteractions } from '../viewport/interactions'
import { matrix, testSvg } from '../viewport/testSvg'
import { KEY_PALETTE_PRESETS } from '../palette/presets'
import { attachPlacementInteractions } from './interactions'

/** Node has no DOM propagation tree. Keep the browser's capture/target/bubble
 * phases explicit so listener order matches the production Editor. */
function windowSurface() {
  const capture = new EventTarget()
  const bubble = new EventTarget()
  const stopped = new WeakSet<Event>()
  const keyboard = {
    addEventListener(type: string, callback: EventListener, options?: boolean | AddEventListenerOptions) {
      const useCapture = options === true || (typeof options === 'object' && options.capture)
      ;(useCapture ? capture : bubble).addEventListener(type, callback)
    },
    removeEventListener(type: string, callback: EventListener, options?: boolean | EventListenerOptions) {
      const useCapture = options === true || (typeof options === 'object' && options.capture)
      ;(useCapture ? capture : bubble).removeEventListener(type, callback)
    },
  } as unknown as Window
  const dispatch = (target: EventTarget, type: string, values: Record<string, unknown> = {}) => {
    const event = new Event(type, { cancelable: true })
    Object.assign(event, values)
    Object.defineProperty(event, 'target', { value: target })
    const stop = event.stopImmediatePropagation.bind(event)
    event.stopImmediatePropagation = () => { stopped.add(event); stop() }
    capture.dispatchEvent(event)
    if (!stopped.has(event) && target !== keyboard) target.dispatchEvent(event)
    if (!stopped.has(event)) bubble.dispatchEvent(event)
    return event
  }
  return { keyboard, dispatch }
}

function setup() {
  const surface = windowSurface()
  const { keyboard, dispatch } = surface
  const { svg, raw } = testSvg(matrix(64, 0, 0, 64, 400, 240))
  Object.assign(raw, { contains: (target: unknown) => target === svg, closest: () => null })
  const layout = createDefaultLayout({ name: 'Ownership' })
  layout.keys = [createDefaultKey({ id: 'key-1', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })]
  let selection = selectKeys(layout.keys, ['key-1'])
  let viewport = createDefaultViewport()
  let panActive = false
  let canvasPointerDown = false
  let focused = true
  const gestureCommit = vi.fn()
  const placementCommit = vi.fn(() => !canvasPointerDown)
  const controls = () => computeEditorControlVisual(layout, selection, 'resize', 'center', 64)
  // Production SVG capture guards execute before all target bubble listeners.
  svg.addEventListener('pointerdown', () => { canvasPointerDown = true })
  svg.addEventListener('pointerup', () => { canvasPointerDown = false })
  const detachViewport = attachViewportInteractions({ svg, keyboard,
    getState: () => viewport, getSize: () => ({ width: 800, height: 480 }), setState: next => { viewport = next },
    setPanAppearance: active => { panActive = active } })
  let externalBlocked: () => boolean = () => false
  let moveBlocked: () => boolean = () => false
  const control = attachEditorControlInteractions({ svg, keyboard,
    getLayout: () => layout, getSelection: () => selection, getAnchor: () => 'center', getControls: controls,
    getHistory: createHistory, isMoveBlocked: () => externalBlocked() || moveBlocked(),
    setHover: vi.fn(), setPreview: vi.fn(), setFrozenControls: vi.fn(), setControlHover: vi.fn(), setAppearance: vi.fn(),
    finishGesture: gestureCommit, undo: vi.fn(), redo: vi.fn(), isEditorFocused: () => focused })
  const move = attachEditorMoveInteractions({ svg, keyboard, getLayout: () => layout,
    getGroupAreas: () => [], getSelection: () => selection, setSelection: next => { selection = next },
    setHover: vi.fn(), setPreview: vi.fn(), finishGesture: gestureCommit, isEditorFocused: () => focused })
  moveBlocked = () => move.getState().kind !== 'idle'
  const placement = attachPlacementInteractions({ svg, keyboard, getSettings: () => layout.editor,
    isBlocked: () => panActive || move.getState().kind !== 'idle' || !!control.getActive(),
    commit: placementCommit, setAppearance: vi.fn(), isEditorFocused: () => focused,
    isCanvasPoint: point => point.x >= 0 && point.y >= 0 && point.x <= 800 && point.y <= 480 })
  externalBlocked = placement.isActive
  const pointer = (type: string, world = { x: .5, y: .5 }, extras: Record<string, unknown> = {}) => dispatch(svg, type, {
    pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0,
    clientX: world.x * 64 + 400, clientY: world.y * 64 + 240, buttons: type === 'pointerup' ? 0 : 1, ...extras,
  })
  const key = (code: string) => dispatch(svg, 'keydown', { code })
  return { svg, raw, surface, layout, pointer, key, placement, move, control, controls, placementCommit, gestureCommit,
    selection: () => selection, viewport: () => viewport, panActive: () => panActive,
    setFocused: (value: boolean) => { focused = value },
    detach: () => { placement.detach(); move.detach(); control.detach(); detachViewport() } }
}

describe('placement + production viewport/move/control ownership', () => {
  it.each(['key', 'background', 'resize-handle'])('owns %s down before existing controllers and releases before commit', async target => {
    const h = setup()
    const initialSelection = structuredClone(h.selection())
    h.placement.arm(KEY_PALETTE_PRESETS[2])
    const point = target === 'key' ? { x: .5, y: .5 } : target === 'background' ? { x: 3, y: 2 }
      : h.controls().resizeHandles[0].position
    expect(h.pointer('pointerdown', point).defaultPrevented).toBe(true)
    h.pointer('pointermove', { x: 2, y: 2 })
    expect(h.move.getState().kind).toBe('idle')
    expect(h.control.getActive()).toBeUndefined()
    expect(h.selection()).toEqual(initialSelection)
    h.pointer('pointerup', { x: 2, y: 2 })
    await Promise.resolve()
    expect(h.placementCommit).toHaveBeenCalledTimes(1)
    expect(h.placementCommit.mock.results[0].value).toBe(true)
    expect(h.gestureCommit).not.toHaveBeenCalled()
    h.detach()
  })
  it.each(['middle', 'space'])('passes %s pan through, preserving Selection and armed session on up', async mode => {
    const h = setup()
    const before = structuredClone(h.viewport())
    h.placement.arm(KEY_PALETTE_PRESETS[2])
    if (mode === 'space') h.key('Space')
    h.pointer('pointerdown', { x: .5, y: .5 }, { button: mode === 'middle' ? 1 : 0 })
    expect(h.panActive()).toBe(true)
    h.pointer('pointermove', { x: 1.5, y: .5 })
    h.pointer('pointerup', { x: 1.5, y: .5 })
    await Promise.resolve()
    expect(h.viewport().centerWorld.x).toBe(before.centerWorld.x - 1)
    expect(h.placement.isActive()).toBe(true)
    expect(h.move.getState().kind).toBe('idle')
    expect(h.control.getActive()).toBeUndefined()
    expect(h.selection().selectedKeyIds).toEqual(['key-1'])
    expect(h.placementCommit).not.toHaveBeenCalled()
    h.detach()
  })
  it('prevents middle/Space pan from starting once a placement pointer owns its gesture', async () => {
    const h = setup()
    h.placement.arm(KEY_PALETTE_PRESETS[2])
    h.pointer('pointerdown')
    h.key('Space')
    h.pointer('pointerdown', { x: 1, y: 1 }, { pointerId: 8, button: 1 })
    expect(h.panActive()).toBe(false)
    h.pointer('pointerup')
    await Promise.resolve()
    expect(h.placementCommit).toHaveBeenCalledTimes(1)
    h.detach()
  })
  it.each(['move', 'resize', 'pan'])('does not arm during an existing %s gesture', mode => {
    const h = setup()
    if (mode === 'pan') h.pointer('pointerdown', { x: .5, y: .5 }, { button: 1 })
    else h.pointer('pointerdown', mode === 'resize' ? h.controls().resizeHandles[0].position : { x: .5, y: .5 })
    expect(h.placement.arm(KEY_PALETTE_PRESETS[2])).toBe(false)
    h.detach()
  })
  it('Escape cancels placement at capture without clearing selection in Move keydown', () => {
    const h = setup()
    h.placement.arm(KEY_PALETTE_PRESETS[2])
    h.key('Escape')
    expect(h.placement.isActive()).toBe(false)
    expect(h.selection().selectedKeyIds).toEqual(['key-1'])
    h.detach()
  })
  it('ignores normal capture release after successful placement and can place again', async () => {
    const h = setup()
    h.placement.arm(KEY_PALETTE_PRESETS[2])
    h.pointer('pointerdown')
    h.pointer('pointerup')
    h.pointer('lostpointercapture')
    await Promise.resolve()
    expect(h.placementCommit).toHaveBeenCalledTimes(1)
    h.placement.arm(KEY_PALETTE_PRESETS[2])
    h.pointer('pointerdown')
    h.pointer('pointerup')
    await Promise.resolve()
    expect(h.placementCommit).toHaveBeenCalledTimes(2)
    h.detach()
  })
})

it('Escape affects the focused Editor only when several independent instances are armed', () => {
  const { keyboard, dispatch } = windowSurface()
  const instances = Array.from({ length: 2 }, () => {
    const { svg, raw } = testSvg()
    Object.assign(raw, { contains: (target: unknown) => target === svg })
    const controller = attachPlacementInteractions({ svg, keyboard,
      getSettings: () => createDefaultLayout({ name: 'Instance' }).editor, isBlocked: () => false,
      commit: vi.fn(() => true), setAppearance: vi.fn(), isEditorFocused: () => active === svg })
    controller.arm(KEY_PALETTE_PRESETS[2])
    return { svg, controller }
  })
  const active = instances[1].svg
  dispatch(active, 'keydown', { code: 'Escape' })
  expect(instances[0].controller.isActive()).toBe(true)
  expect(instances[1].controller.isActive()).toBe(false)
  instances.forEach(item => item.controller.detach())
})
