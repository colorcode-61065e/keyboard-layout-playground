import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHistory } from '../../../core/editor/history'
import { selectKeys } from '../../../core/editor/selectionState'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { KeyGeometrySnapshot } from '../../../core/geometry/selection'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { createDefaultViewport, viewportPointToWorld } from '../../../core/viewport/viewport'
import { applyMoveCommit } from './document'
import { attachEditorMoveInteractions } from './interactions'
import { emit, matrix, testSvg } from '../viewport/testSvg'

let frames: Map<number, FrameRequestCallback>
let nextFrameId: number

function runFrame(timestamp: number) {
  const entry = frames.entries().next().value as [number, FrameRequestCallback] | undefined
  if (!entry) throw new Error('Expected an edge auto-pan frame')
  frames.delete(entry[0])
  entry[1](timestamp)
}

beforeEach(() => {
  frames = new Map()
  nextFrameId = 1
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    const id = nextFrameId++
    frames.set(id, callback)
    return id
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { frames.delete(id) })
})
afterEach(() => { vi.unstubAllGlobals() })

function setup(kind: 'single' | 'multi' | 'group') {
  const { svg } = testSvg(matrix(64, 0, 0, 64, 400, 240))
  const keyboard = new EventTarget()
  let layout = createDefaultLayout({ name: 'Move edge auto-pan' })
  layout.editor.snapMode = 'free'
  layout.keys = [
    createDefaultKey({ id: 'a', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } }),
    createDefaultKey({ id: 'b', position: { x: 2, y: 0 }, primary: { width: 1, height: 1 } }),
    createDefaultKey({ id: 'c', position: { x: 5, y: 0 }, primary: { width: 1, height: 1 } }),
  ]
  layout.keys[0].groupId = layout.keys[1].groupId = 'g'
  layout.groups = [{ id: 'g', name: 'Group', color: '#6655AA' }]
  let selection: SelectionState = selectKeys(layout.keys,
    kind === 'single' ? ['a'] : kind === 'multi' ? ['a', 'b'] : ['c'])
  let history = createHistory()
  let preview: readonly KeyGeometrySnapshot[] | undefined
  let viewport = createDefaultViewport()
  const size = { width: 800, height: 480 }
  const status = vi.fn()
  const controller = attachEditorMoveInteractions({
    svg, keyboard: keyboard as unknown as Window,
    getLayout: () => layout,
    getGroupAreas: () => [{ groupId: 'g', bounds: { x: -.25, y: -.5, width: 3.5, height: 2 } }],
    getSelection: () => selection,
    setSelection: next => { selection = next },
    setHover: vi.fn(),
    setPreview: next => { preview = next },
    finishGesture: result => {
      const next = applyMoveCommit(layout, history, result)
      layout = next.layout
      history = next.history
    },
    viewport: {
      getState: () => viewport,
      getSize: () => size,
      setState: next => { viewport = next },
      clientToViewportLocal: client => ({ ...client }),
      clientToWorld: client => viewportPointToWorld(viewport, size, client),
    },
    onEdgeAutoPanChange: status,
    isEditorFocused: () => true,
  })
  const start = kind === 'group' ? { x: 496, y: 224 } : { x: 432, y: 272 }
  const pointer = (type: string, client = start, extras: Record<string, unknown> = {}) => emit(svg, type, {
    pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0,
    buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1,
    clientX: client.x, clientY: client.y, ...extras,
  })
  return { controller, pointer, start, status, preview: () => preview, viewport: () => viewport,
    layout: () => layout, history: () => history, selection: () => selection }
}

describe.each(['single', 'multi', 'group'] as const)('%s Move edge auto-pan', kind => {
  it('recomputes from the start snapshot and latest live Viewport while a stationary pointer pans', () => {
    const h = setup(kind)
    const before = structuredClone(h.layout())
    h.pointer('pointerdown')
    h.pointer('pointermove', { x: 796, y: h.start.y })
    expect(h.controller.getState().kind).toBe('active')
    expect(frames.size).toBe(1)
    const previewBeforeFrame = structuredClone(h.preview())
    runFrame(0)
    runFrame(100)
    expect(h.viewport().centerWorld.x).toBeGreaterThan(0)
    expect(h.preview()).not.toEqual(previewBeforeFrame)
    expect(h.layout()).toEqual(before)
    h.pointer('pointerup', { x: 796, y: h.start.y })
    expect(frames.size).toBe(0)
    expect(h.history().past).toHaveLength(1)
    const expectedTargets = kind === 'single' ? 1 : 2
    expect(h.history().past[0].targetKeyIds).toHaveLength(expectedTargets)
    h.controller.detach()
  })
})

it('stops on edge exit and preserves auto-panned Viewport when navigation-preempt rolls Move back', () => {
  const h = setup('multi')
  const before = structuredClone(h.layout())
  h.pointer('pointerdown')
  h.pointer('pointermove', { x: 796, y: h.start.y })
  runFrame(0)
  runFrame(100)
  const panned = structuredClone(h.viewport())
  h.pointer('pointermove', { x: 600, y: h.start.y })
  expect(frames.size).toBe(0)
  h.pointer('pointermove', { x: 796, y: h.start.y })
  expect(frames.size).toBe(1)
  expect(h.controller.cancel('navigation-preempt')).toBe(true)
  expect(frames.size).toBe(0)
  expect(h.viewport()).toEqual(panned)
  expect(h.layout()).toEqual(before)
  expect(h.history()).toEqual({ past: [], future: [] })
  expect(h.selection().selectedKeyIds).toEqual(['a', 'b'])
  h.controller.detach()
})
