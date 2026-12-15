// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultGroup, createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { KeyboardLayout } from '../../../core/model/layout'
import { EditorViewport } from '../viewport/EditorViewport'
// The touch diagnostics (showTouchStatus) are development-only; their texts come with the development pages.
import '../../../shared/i18n/showcaseResources'
import { matrix } from '../viewport/testSvg'

let host: HTMLDivElement
let root: Root
let observers: Array<{ callback: ResizeObserverCallback; target?: Element }>
let captures: Set<number>
let currentLayout: KeyboardLayout
let documentSession: object
let renderNumber: number

const pointer = async (target: Element, type: string, extras: Record<string, unknown> = {}) => {
  await act(async () => {
    const event = new Event(type, { bubbles: true, cancelable: true, composed: true })
    const terminal = type === 'pointerup' || type === 'pointercancel' || type === 'lostpointercapture'
    Object.assign(event, { pointerId: 1, pointerType: 'touch', button: 0, buttons: terminal ? 0 : 1,
      clientX: 32, clientY: 32, isPrimary: true, ...extras })
    target.dispatchEvent(event)
  })
}
const fixture = () => {
  const layout = createDefaultLayout({ name: 'Touch ownership' })
  layout.keys = [
    createDefaultKey({ id: 'a', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } }),
    createDefaultKey({ id: 'b', position: { x: 2, y: 0 }, primary: { width: 1, height: 1 } }),
    createDefaultKey({ id: 'c', position: { x: 4, y: 0 }, primary: { width: 1, height: 1 } }),
  ]
  layout.groups = [createDefaultGroup('g', 'Touch group')]
  layout.keys[0].groupId = layout.keys[1].groupId = 'g'
  return layout
}
const diagnostics = () => host.querySelector('[aria-label="Touch interaction diagnostics"]')!.textContent!
const lifecycleDiagnostics = () => host.querySelector('[aria-label="Lifecycle diagnostics"]')!.textContent!
const moveStatus = () => host.querySelector('[aria-label="Move status"]')!.textContent!
const keyPosition = (id: string) => currentLayout.keys.find(key => key.id === id)!.position
const keyElement = (id: string) => host.querySelector<SVGGElement>(`g[data-key-id="${id}"]`)!
const svgElement = () => host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
const measure = async () => act(async () => observers.forEach(observer => observer.target && observer.callback([
  { contentRect: { width: 800, height: 400 } } as ResizeObserverEntry,
], {} as ResizeObserver)))
const renderEditor = async (layout = fixture(), initialSelection: SelectionState = {
  selectedKeyIds: ['a'], activeKeyId: 'a',
}) => {
  currentLayout = layout
  documentSession = {}
  await act(async () => root.render(<EditorViewport key={++renderNumber} layout={layout} documentSession={documentSession}
    showSelectionStatus showMoveStatus showLifecycleStatus showTouchStatus initialSelection={initialSelection}
    onLayoutChange={next => { currentLayout = next }} />))
  await measure()
}
const transferImplicitCapture = async (target: Element, pointerId: number, extras: Record<string, unknown> = {}) => {
  await pointer(target, 'lostpointercapture', { pointerId, ...extras })
}

beforeEach(async () => {
  host = document.createElement('div'); document.body.append(host); root = createRoot(host); observers = []; captures = new Set(); renderNumber = 0
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class {
    entry: { callback: ResizeObserverCallback; target?: Element }
    constructor(callback: ResizeObserverCallback) { this.entry = { callback }; observers.push(this.entry) }
    observe(target: Element) { this.entry.target = target }
    disconnect() { this.entry.target = undefined }
  })
  Object.assign(SVGSVGElement.prototype, {
    getScreenCTM: () => matrix(64, 0, 0, 64, 0, 0),
    createSVGPoint: () => ({ x: 0, y: 0, matrixTransform(m: ReturnType<typeof matrix>) {
      return { x: m.a * this.x + m.c * this.y + m.e, y: m.b * this.x + m.d * this.y + m.f }
    } }),
    setPointerCapture: vi.fn((pointerId: number) => captures.add(pointerId)),
    hasPointerCapture: (pointerId: number) => captures.has(pointerId),
    releasePointerCapture: vi.fn((pointerId: number) => captures.delete(pointerId)),
  })
  await renderEditor()
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('production EditorViewport touch ownership', () => {
  it('keeps Touch Move active through implicit Key capture transfer and commits on pointerup', async () => {
    const svg = svgElement()
    const key = keyElement('b')
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    const initialTransform = key.getAttribute('transform')
    expect(keyPosition('b')).toEqual({ x: 2, y: 0 })
    await pointer(key, 'pointerdown', { pointerId: 41, clientX: 160, clientY: 32 })
    expect(svg.dataset.canvasTouchCount).toBe('1')
    expect(svg.dataset.moveState).toBe('pending')
    expect(svg.dataset.pointerOwner).toBe('move')
    expect(lifecycleDiagnostics()).toContain('Selection: b')
    await pointer(key, 'pointermove', { pointerId: 41, clientX: 224, clientY: 32 })
    expect(svg.dataset.moveState).toBe('active')
    expect(captures.has(41)).toBe(true)
    expect(keyElement('b').getAttribute('transform')).not.toBe(initialTransform)
    expect(keyPosition('b')).toEqual({ x: 2, y: 0 })
    await transferImplicitCapture(key, 41, { clientX: 224, clientY: 32 })
    expect(svg.dataset.moveState).toBe('active')
    expect(svg.dataset.pointerOwner).toBe('move')
    expect(svg.dataset.canvasTouchCount).toBe('1')
    await pointer(svg, 'pointerup', { pointerId: 41, clientX: 224, clientY: 32 })
    expect(svg.dataset.moveState).toBe('idle')
    expect(svg.dataset.pointerOwner).toBe('idle')
    expect(svg.dataset.canvasTouchCount).toBe('0')
    expect(keyPosition('b')).toEqual({ x: 3, y: 0 })
    expect(moveStatus()).toContain('History: 1 undo / 0 redo')
    expect(lifecycleDiagnostics()).toContain('Committed document revision: 1')
  })

  it('commits a selected Key Touch Move even when the first canvas touch is not the UA primary pointer', async () => {
    await renderEditor(fixture(), { selectedKeyIds: ['b'], activeKeyId: 'b' })
    const svg = svgElement()
    const key = keyElement('b')
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    await pointer(key, 'pointerdown', { pointerId: 42, isPrimary: false, clientX: 160, clientY: 32 })
    expect(svg.dataset.moveState).toBe('pending')
    expect(svg.dataset.canvasTouchCount).toBe('1')
    await pointer(key, 'pointermove', { pointerId: 42, isPrimary: false, clientX: 224, clientY: 32 })
    expect(svg.dataset.moveState).toBe('active')
    await transferImplicitCapture(key, 42, { isPrimary: false, clientX: 224, clientY: 32 })
    await pointer(svg, 'pointerup', { pointerId: 42, isPrimary: false, clientX: 224, clientY: 32 })
    expect(keyPosition('b')).toEqual({ x: 3, y: 0 })
    expect(lifecycleDiagnostics()).toContain('Selection: b · Active: b')
    expect(moveStatus()).toContain('History: 1 undo / 0 redo')
    expect(svg.dataset.pointerOwner).toBe('idle')
    expect(svg.dataset.canvasTouchCount).toBe('0')
  })

  it('moves the complete Touch-dragged Selection in one History entry and restores it with one Undo', async () => {
    await renderEditor(fixture(), { selectedKeyIds: ['a', 'b'], activeKeyId: 'a' })
    const svg = svgElement()
    const key = keyElement('a')
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    await pointer(key, 'pointerdown', { pointerId: 43, clientX: 32, clientY: 32 })
    await pointer(key, 'pointermove', { pointerId: 43, clientX: 96, clientY: 32 })
    expect(svg.dataset.moveState).toBe('active')
    await transferImplicitCapture(key, 43, { clientX: 96, clientY: 32 })
    await pointer(svg, 'pointerup', { pointerId: 43, clientX: 96, clientY: 32 })
    expect(keyPosition('a')).toEqual({ x: 1, y: 0 })
    expect(keyPosition('b')).toEqual({ x: 3, y: 0 })
    expect(keyPosition('c')).toEqual({ x: 4, y: 0 })
    expect(lifecycleDiagnostics()).toContain('Selection: a, b · Active: a')
    expect(moveStatus()).toContain('History: 1 undo / 0 redo')

    const undo = Array.from(host.querySelectorAll<HTMLButtonElement>('button'))
      .find(button => button.getAttribute('aria-label') === 'Undo')!
    expect(undo).toBeDefined()
    await act(async () => undo.click())
    expect(keyPosition('a')).toEqual({ x: 0, y: 0 })
    expect(keyPosition('b')).toEqual({ x: 2, y: 0 })
    expect(keyPosition('c')).toEqual({ x: 4, y: 0 })
    expect(moveStatus()).toContain('History: 0 undo / 1 redo')
  })

  it('moves all Group members by Touch while leaving a nonmember unchanged', async () => {
    await renderEditor(fixture(), { selectedKeyIds: ['c'], activeKeyId: 'c' })
    const svg = svgElement()
    const group = host.querySelector<SVGRectElement>('g[data-group-id="g"] rect[data-group-stroke]')!
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    await pointer(group, 'pointerdown', { pointerId: 44, clientX: 96, clientY: 32 })
    expect(svg.dataset.moveState).toBe('pending')
    await pointer(group, 'pointermove', { pointerId: 44, clientX: 160, clientY: 32 })
    expect(svg.dataset.moveState).toBe('active')
    await transferImplicitCapture(group, 44, { clientX: 160, clientY: 32 })
    await pointer(svg, 'pointerup', { pointerId: 44, clientX: 160, clientY: 32 })
    expect(keyPosition('a')).toEqual({ x: 1, y: 0 })
    expect(keyPosition('b')).toEqual({ x: 3, y: 0 })
    expect(keyPosition('c')).toEqual({ x: 4, y: 0 })
    expect(moveStatus()).toContain('History: 1 undo / 0 redo')
    expect(lifecycleDiagnostics()).toContain('Committed document revision: 1')
  })

  it('keeps the Touch Move activation threshold at 8 CSS px', async () => {
    await renderEditor(fixture(), { selectedKeyIds: ['b'], activeKeyId: 'b' })
    let svg = svgElement()
    let key = keyElement('b')
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    await pointer(key, 'pointerdown', { pointerId: 45, clientX: 160, clientY: 32 })
    await pointer(key, 'pointermove', { pointerId: 45, clientX: 167, clientY: 32 })
    expect(svg.dataset.moveState).toBe('pending')
    await pointer(svg, 'pointerup', { pointerId: 45, clientX: 167, clientY: 32 })
    expect(keyPosition('b')).toEqual({ x: 2, y: 0 })
    expect(moveStatus()).toContain('History: 0 undo / 0 redo')

    await renderEditor(fixture(), { selectedKeyIds: ['b'], activeKeyId: 'b' })
    svg = svgElement()
    key = keyElement('b')
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    await pointer(key, 'pointerdown', { pointerId: 46, clientX: 160, clientY: 32 })
    await pointer(key, 'pointermove', { pointerId: 46, clientX: 168, clientY: 32 })
    expect(svg.dataset.moveState).toBe('active')
    await transferImplicitCapture(key, 46, { clientX: 168, clientY: 32 })
    await pointer(svg, 'pointercancel', { pointerId: 46, clientX: 168, clientY: 32 })
    expect(svg.dataset.moveState).toBe('idle')
    expect(keyPosition('b')).toEqual({ x: 2, y: 0 })
    expect(moveStatus()).toContain('History: 0 undo / 0 redo')
  })

  it('rolls an active Touch Move back on pointercancel without History', async () => {
    await renderEditor(fixture(), { selectedKeyIds: ['b'], activeKeyId: 'b' })
    const svg = svgElement()
    const key = keyElement('b')
    const startTransform = key.getAttribute('transform')
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    await pointer(key, 'pointerdown', { pointerId: 47, clientX: 160, clientY: 32 })
    await pointer(key, 'pointermove', { pointerId: 47, clientX: 224, clientY: 32 })
    expect(keyElement('b').getAttribute('transform')).not.toBe(startTransform)
    await transferImplicitCapture(key, 47, { clientX: 224, clientY: 32 })
    await pointer(svg, 'pointercancel', { pointerId: 47, clientX: 224, clientY: 32 })
    expect(svg.dataset.moveState).toBe('idle')
    expect(svg.dataset.pointerOwner).toBe('idle')
    expect(svg.dataset.canvasTouchCount).toBe('0')
    expect(keyPosition('b')).toEqual({ x: 2, y: 0 })
    expect(keyElement('b').getAttribute('transform')).toBe(startTransform)
    expect(moveStatus()).toContain('History: 0 undo / 0 redo')
  })

  it('preempts an active Key Touch Move, restores Geometry and Selection, then continues as Touch Pinch', async () => {
    const svg = svgElement()
    const key = keyElement('b')
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    await pointer(key, 'pointerdown', { pointerId: 48, clientX: 160, clientY: 32 })
    expect(lifecycleDiagnostics()).toContain('Selection: b')
    await pointer(key, 'pointermove', { pointerId: 48, clientX: 224, clientY: 32 })
    expect(svg.dataset.moveState).toBe('active')
    await transferImplicitCapture(key, 48, { clientX: 224, clientY: 32 })
    await pointer(svg, 'pointerdown', { pointerId: 49, isPrimary: false, clientX: 400, clientY: 200 })
    expect(svg.dataset.moveState).toBe('idle')
    expect(svg.dataset.pointerOwner).toBe('viewport-touch-navigation')
    expect(svg.dataset.viewportInteraction).toBe('touch-pinch')
    expect(keyPosition('b')).toEqual({ x: 2, y: 0 })
    expect(lifecycleDiagnostics()).toContain('Selection: a · Active: a')
    expect(moveStatus()).toContain('History: 0 undo / 0 redo')
    expect(lifecycleDiagnostics()).toContain('Committed document revision: 0')
    await pointer(svg, 'lostpointercapture', { pointerId: 48, clientX: 224, clientY: 32 })
    expect(svg.dataset.viewportInteraction).toBe('touch-pinch')
    await pointer(svg, 'pointerup', { pointerId: 48, clientX: 224, clientY: 32 })
    await pointer(svg, 'pointerup', { pointerId: 49, isPrimary: false, clientX: 400, clientY: 200 })
  })

  it('keeps a new one-finger Background Touch drag on the Marquee path', async () => {
    const svg = svgElement()
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    await pointer(svg, 'pointerdown', { pointerId: 50, clientX: 700, clientY: 320 })
    expect(svg.dataset.moveState).toBe('pending-marquee')
    await pointer(svg, 'pointermove', { pointerId: 50, clientX: 760, clientY: 360 })
    expect(svg.dataset.moveState).toBe('active-marquee')
    expect(svg.dataset.viewportInteraction).toBe('idle')
    await pointer(svg, 'pointercancel', { pointerId: 50, clientX: 760, clientY: 360 })
    expect(svg.dataset.moveState).toBe('idle')
    expect(moveStatus()).toContain('History: 0 undo / 0 redo')
  })

  it.each(['mouse', 'pen'] as const)('keeps %s Key Move on the production path', async pointerType => {
    await renderEditor(fixture(), { selectedKeyIds: ['b'], activeKeyId: 'b' })
    const svg = svgElement()
    const key = keyElement('b')
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    await pointer(key, 'pointerdown', { pointerId: pointerType === 'mouse' ? 51 : 52, pointerType,
      clientX: 160, clientY: 32 })
    await pointer(key, 'pointermove', { pointerId: pointerType === 'mouse' ? 51 : 52, pointerType,
      clientX: 224, clientY: 32 })
    expect(svg.dataset.moveState).toBe('active')
    if (pointerType === 'pen') await transferImplicitCapture(key, 52, { pointerType, clientX: 224, clientY: 32 })
    await pointer(svg, 'pointerup', { pointerId: pointerType === 'mouse' ? 51 : 52, pointerType,
      clientX: 224, clientY: 32 })
    expect(keyPosition('b')).toEqual({ x: 3, y: 0 })
    expect(moveStatus()).toContain('History: 1 undo / 0 redo')
    expect(svg.dataset.canvasTouchCount).toBe('0')
  })

  it('preempts an unselected Pending Move, restores Selection, and does not move the viewport or document', async () => {
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    const initialViewBox = svg.getAttribute('viewBox')
    await pointer(svg, 'pointerdown', { pointerId: 1, clientX: 160, clientY: 32 })
    expect(host.querySelector('[aria-label="Lifecycle diagnostics"]')!.textContent).toContain('Selection: b')
    await pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false, clientX: 500, clientY: 250 })
    expect(host.querySelector('[aria-label="Lifecycle diagnostics"]')!.textContent).toContain('Selection: a')
    expect(diagnostics()).toContain('Owner: viewport touch navigation')
    expect(diagnostics()).toContain('Active canvas touches: 2')
    expect(diagnostics()).toContain('Viewport: touch pinch')
    expect(host.querySelector('[aria-label="Move status"]')!.textContent).toContain('History: 0 undo / 0 redo')
    expect(host.querySelector('[aria-label="Lifecycle diagnostics"]')!.textContent).toContain('Committed document revision: 0')
    expect(svg.getAttribute('viewBox')).toBe(initialViewBox)
    await pointer(svg, 'pointerup', { pointerId: 1 })
    await pointer(svg, 'pointerup', { pointerId: 2, isPrimary: false })
    expect(diagnostics()).toContain('Owner: idle')
    expect(diagnostics()).toContain('Active canvas touches: 0')
  })

  it('uses typed viewport state rather than a mutated pan dataset as the Move block source', async () => {
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    svg.dataset.panActive = 'true'
    await pointer(svg, 'pointerdown', { pointerId: 7, pointerType: 'mouse', clientX: 32, clientY: 32 })
    expect(host.querySelector('[aria-label="Move status"]')!.textContent).toContain('Move: pending')
    await pointer(svg, 'pointercancel', { pointerId: 7, pointerType: 'mouse' })
  })

  it('keeps Placement ownership when an additional canvas touch arrives', async () => {
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    Object.assign(document, { elementFromPoint: () => svg })
    const palette = host.querySelector<HTMLButtonElement>('.editor-add-key-button')!
    if (palette.getAttribute('aria-expanded') !== 'true') await act(async () => palette.click())
    const preset = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(button => button.getAttribute('aria-label') === 'Place 1.00u')!
    await act(async () => preset.click())
    await pointer(svg, 'pointerdown', { pointerId: 1 })
    await pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false, clientX: 100 })
    expect(diagnostics()).toContain('Owner: placement')
    expect(diagnostics()).toContain('Viewport: idle')
    expect(host.querySelector('[aria-label="Move status"]')!.textContent).toContain('History: 0 undo / 0 redo')
    await pointer(svg, 'pointercancel', { pointerId: 1 })
    await pointer(svg, 'pointercancel', { pointerId: 2, isPrimary: false })
  })

  it('pans and pinches, continues with one finger, restarts pinch without a jump, and commits on final up', async () => {
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    await pointer(svg, 'pointerdown', { pointerId: 1, clientX: 200, clientY: 200 })
    await pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false, clientX: 400, clientY: 200 })
    expect(svg.setPointerCapture).toHaveBeenCalledWith(1)
    expect(svg.setPointerCapture).toHaveBeenCalledWith(2)
    const start = svg.getAttribute('viewBox')
    await pointer(svg, 'pointermove', { pointerId: 1, clientX: 264, clientY: 232 })
    await pointer(svg, 'pointermove', { pointerId: 2, isPrimary: false, clientX: 464, clientY: 232 })
    expect(svg.getAttribute('viewBox')).not.toBe(start)
    const afterPan = svg.getAttribute('viewBox')
    await pointer(svg, 'pointermove', { pointerId: 1, clientX: 164, clientY: 232 })
    await pointer(svg, 'pointermove', { pointerId: 2, isPrimary: false, clientX: 564, clientY: 232 })
    expect(svg.getAttribute('viewBox')).not.toBe(afterPan)
    expect(svg.dataset.viewportInteraction).toBe('touch-pinch')

    await pointer(svg, 'pointerup', { pointerId: 2, isPrimary: false, clientX: 564, clientY: 232 })
    expect(svg.dataset.viewportInteraction).toBe('touch-pan')
    const beforeOneFingerPan = svg.getAttribute('viewBox')
    await pointer(svg, 'pointermove', { pointerId: 1, clientX: 228, clientY: 264 })
    expect(svg.getAttribute('viewBox')).not.toBe(beforeOneFingerPan)

    const beforeRestart = svg.getAttribute('viewBox')
    await pointer(svg, 'pointerdown', { pointerId: 3, isPrimary: false, clientX: 500, clientY: 264 })
    expect(svg.dataset.viewportInteraction).toBe('touch-pinch')
    expect(svg.getAttribute('viewBox')).toBe(beforeRestart)
    await pointer(svg, 'pointerup', { pointerId: 3, isPrimary: false, clientX: 500, clientY: 264 })
    await pointer(svg, 'pointerup', { pointerId: 1, clientX: 228, clientY: 264 })
    expect(svg.dataset.viewportInteraction).toBe('idle')
    expect(svg.dataset.pointerOwner).toBe('idle')
    expect(svg.dataset.canvasTouchCount).toBe('0')
    expect(host.querySelector('[aria-label="Move status"]')!.textContent).toContain('History: 0 undo / 0 redo')
    expect(host.querySelector('[aria-label="Lifecycle diagnostics"]')!.textContent).toContain('Committed document revision: 0')
    await pointer(svg, 'pointerdown', { pointerId: 8, clientX: 740, clientY: 340 })
    await pointer(svg, 'pointermove', { pointerId: 8, clientX: 790, clientY: 380 })
    expect(svg.dataset.moveState).toBe('active-marquee')
    await pointer(svg, 'pointercancel', { pointerId: 8, clientX: 790, clientY: 380 })
  })

  it('rolls the entire viewport session back on an active driver cancel', async () => {
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    const start = svg.getAttribute('viewBox')
    await pointer(svg, 'pointerdown', { pointerId: 1, clientX: 200, clientY: 200 })
    await pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false, clientX: 400, clientY: 200 })
    await pointer(svg, 'pointermove', { pointerId: 1, clientX: 264, clientY: 232 })
    await pointer(svg, 'pointermove', { pointerId: 2, isPrimary: false, clientX: 464, clientY: 232 })
    expect(svg.getAttribute('viewBox')).not.toBe(start)
    await pointer(svg, 'pointercancel', { pointerId: 1, clientX: 264, clientY: 232 })
    expect(svg.getAttribute('viewBox')).toBe(start)
    expect(svg.dataset.viewportInteraction).toBe('idle')
    expect(svg.dataset.canvasTouchCount).toBe('0')
  })

  it('keeps the oldest active pair when a third touch moves or ends', async () => {
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    await pointer(svg, 'pointerdown', { pointerId: 10, clientX: 200, clientY: 200 })
    await pointer(svg, 'pointerdown', { pointerId: 4, isPrimary: false, clientX: 400, clientY: 200 })
    await pointer(svg, 'pointerdown', { pointerId: 1, isPrimary: false, clientX: 500, clientY: 300 })
    expect(svg.dataset.touchDriverPointerIds).toBe('10,4')
    const beforeExtraMove = svg.getAttribute('viewBox')
    await pointer(svg, 'pointermove', { pointerId: 1, isPrimary: false, clientX: 700, clientY: 350 })
    expect(svg.getAttribute('viewBox')).toBe(beforeExtraMove)
    await pointer(svg, 'pointerup', { pointerId: 1, isPrimary: false, clientX: 700, clientY: 350 })
    expect(svg.dataset.viewportInteraction).toBe('touch-pinch')
    expect(svg.dataset.touchDriverPointerIds).toBe('10,4')
    await pointer(svg, 'pointerdown', { pointerId: 5, isPrimary: false, clientX: 600, clientY: 260 })
    const beforeDriverChange = svg.getAttribute('viewBox')
    await pointer(svg, 'pointerup', { pointerId: 10, clientX: 200, clientY: 200 })
    expect(svg.dataset.touchDriverPointerIds).toBe('4,5')
    expect(svg.getAttribute('viewBox')).toBe(beforeDriverChange)
    await pointer(svg, 'pointerup', { pointerId: 4, isPrimary: false, clientX: 400, clientY: 200 })
    await pointer(svg, 'pointerup', { pointerId: 5, isPrimary: false, clientX: 600, clientY: 260 })
  })

  it('stays pending for a near-zero pair, activates from current positions, and never promotes inactive pending to pan', async () => {
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    const start = svg.getAttribute('viewBox')
    await pointer(svg, 'pointerdown', { pointerId: 1, clientX: 300, clientY: 200 })
    await pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false, clientX: 300, clientY: 200 })
    expect(svg.dataset.viewportInteraction).toBe('touch-navigation-pending')
    await pointer(svg, 'pointerup', { pointerId: 2, isPrimary: false, clientX: 300, clientY: 200 })
    expect(svg.dataset.viewportInteraction).toBe('touch-navigation-pending')
    await pointer(svg, 'pointerup', { pointerId: 1, clientX: 300, clientY: 200 })
    expect(svg.dataset.viewportInteraction).toBe('idle')
    expect(svg.getAttribute('viewBox')).toBe(start)

    await pointer(svg, 'pointerdown', { pointerId: 3, clientX: 300, clientY: 200 })
    await pointer(svg, 'pointerdown', { pointerId: 4, isPrimary: false, clientX: 300, clientY: 200 })
    await pointer(svg, 'pointermove', { pointerId: 4, isPrimary: false, clientX: 420, clientY: 200 })
    expect(svg.dataset.viewportInteraction).toBe('touch-pinch')
    expect(svg.getAttribute('viewBox')).toBe(start)
    await pointer(svg, 'pointerup', { pointerId: 3, clientX: 300, clientY: 200 })
    await pointer(svg, 'pointerup', { pointerId: 4, isPrimary: false, clientX: 420, clientY: 200 })
  })

  it('applies the terminal pointerup position before continuing with one finger', async () => {
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    await pointer(svg, 'pointerdown', { pointerId: 1, clientX: 200, clientY: 200 })
    await pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false, clientX: 400, clientY: 200 })
    const beforeUp = svg.getAttribute('viewBox')
    await pointer(svg, 'pointerup', { pointerId: 2, isPrimary: false, clientX: 600, clientY: 240 })
    expect(svg.getAttribute('viewBox')).not.toBe(beforeUp)
    expect(svg.dataset.viewportInteraction).toBe('touch-pan')
    await pointer(svg, 'pointerup', { pointerId: 1, clientX: 200, clientY: 200 })
  })

  it('waits at near-zero distance when restarting from Pan, then resumes Pinch without a jump', async () => {
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    await pointer(svg, 'pointerdown', { pointerId: 1, clientX: 200, clientY: 200 })
    await pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false, clientX: 400, clientY: 200 })
    await pointer(svg, 'pointerup', { pointerId: 2, isPrimary: false, clientX: 400, clientY: 200 })
    await pointer(svg, 'pointermove', { pointerId: 1, clientX: 264, clientY: 232 })
    const beforeRestart = svg.getAttribute('viewBox')
    await pointer(svg, 'pointerdown', { pointerId: 3, isPrimary: false, clientX: 264, clientY: 232 })
    expect(svg.dataset.viewportInteraction).toBe('touch-navigation-pending')
    expect(svg.getAttribute('viewBox')).toBe(beforeRestart)
    await pointer(svg, 'pointermove', { pointerId: 3, isPrimary: false, clientX: 400, clientY: 232 })
    expect(svg.dataset.viewportInteraction).toBe('touch-pinch')
    expect(svg.getAttribute('viewBox')).toBe(beforeRestart)
    await pointer(svg, 'pointerup', { pointerId: 3, isPrimary: false, clientX: 400, clientY: 232 })
    await pointer(svg, 'pointerup', { pointerId: 1, clientX: 264, clientY: 232 })
  })

  it('rolls back on unexpected lost capture and window blur', async () => {
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    const start = svg.getAttribute('viewBox')
    await pointer(svg, 'pointerdown', { pointerId: 1, clientX: 200, clientY: 200 })
    await pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false, clientX: 400, clientY: 200 })
    await pointer(svg, 'pointermove', { pointerId: 1, clientX: 264, clientY: 232 })
    await pointer(svg, 'pointermove', { pointerId: 2, isPrimary: false, clientX: 464, clientY: 232 })
    await pointer(svg, 'lostpointercapture', { pointerId: 1, clientX: 264, clientY: 232 })
    expect(svg.getAttribute('viewBox')).toBe(start)
    expect(svg.dataset.viewportInteraction).toBe('idle')

    await pointer(svg, 'pointerdown', { pointerId: 3, clientX: 200, clientY: 200 })
    await pointer(svg, 'pointerdown', { pointerId: 4, isPrimary: false, clientX: 400, clientY: 200 })
    await pointer(svg, 'pointermove', { pointerId: 3, clientX: 300, clientY: 240 })
    await act(async () => window.dispatchEvent(new Event('blur')))
    expect(svg.getAttribute('viewBox')).toBe(start)
    expect(svg.dataset.viewportInteraction).toBe('idle')
    expect(svg.dataset.canvasTouchCount).toBe('0')
  })

  it('ignores the expected capture loss from preemption without double-cancelling the new session', async () => {
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    await pointer(svg, 'pointerdown', { pointerId: 1, clientX: 32, clientY: 32 })
    await pointer(svg, 'pointermove', { pointerId: 1, clientX: 96, clientY: 32 })
    await pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false, clientX: 400, clientY: 200 })
    await pointer(svg, 'lostpointercapture', { pointerId: 1, clientX: 96, clientY: 32 })
    expect(svg.dataset.viewportInteraction).toBe('touch-pinch')
    expect(svg.dataset.pointerOwner).toBe('viewport-touch-navigation')
    expect(svg.dataset.canvasTouchCount).toBe('2')
    await pointer(svg, 'pointerup', { pointerId: 1, clientX: 96, clientY: 32 })
    await pointer(svg, 'pointerup', { pointerId: 2, isPrimary: false, clientX: 400, clientY: 200 })
  })

  it('rolls back and clears ownership when the active content-box size changes', async () => {
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    const centerX = svg.dataset.viewportCenterX
    const centerY = svg.dataset.viewportCenterY
    const pixelsPerU = svg.dataset.viewportPixelsPerU
    await pointer(svg, 'pointerdown', { pointerId: 1, clientX: 200, clientY: 200 })
    await pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false, clientX: 400, clientY: 200 })
    await pointer(svg, 'pointermove', { pointerId: 1, clientX: 264, clientY: 232 })
    await pointer(svg, 'pointermove', { pointerId: 2, isPrimary: false, clientX: 464, clientY: 232 })
    await act(async () => observers.forEach(observer => observer.target && observer.callback([
      { contentRect: { width: 900, height: 400 } } as ResizeObserverEntry,
    ], {} as ResizeObserver)))
    expect(svg.dataset.viewportInteraction).toBe('idle')
    expect(svg.dataset.pointerOwner).toBe('idle')
    expect(svg.dataset.canvasTouchCount).toBe('0')
    expect(svg.dataset.viewportCenterX).toBe(centerX)
    expect(svg.dataset.viewportCenterY).toBe(centerY)
    expect(svg.dataset.viewportPixelsPerU).toBe(pixelsPerU)
  })

  it('blocks wheel and mouse Pan from typed touch state even if DOM datasets are modified', async () => {
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    await pointer(svg, 'pointerdown', { pointerId: 1, clientX: 200, clientY: 200 })
    await pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false, clientX: 400, clientY: 200 })
    const before = svg.getAttribute('viewBox')
    svg.dataset.viewportInteraction = 'idle'
    await act(async () => svg.dispatchEvent(new WheelEvent('wheel', {
      bubbles: true, cancelable: true, deltaY: -100, clientX: 300, clientY: 200,
    })))
    await pointer(svg, 'pointerdown', { pointerId: 99, pointerType: 'mouse', button: 1, clientX: 300, clientY: 200 })
    await pointer(svg, 'pointermove', { pointerId: 99, pointerType: 'mouse', button: 1, clientX: 500, clientY: 200 })
    expect(svg.getAttribute('viewBox')).toBe(before)
    expect(diagnostics()).toContain('Viewport: touch pinch')
    await pointer(svg, 'pointerup', { pointerId: 1, clientX: 200, clientY: 200 })
    await pointer(svg, 'pointerup', { pointerId: 2, isPrimary: false, clientX: 400, clientY: 200 })
  })

  it('rolls back on active coordinate conversion failure and capture failure', async () => {
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    const start = svg.getAttribute('viewBox')
    await pointer(svg, 'pointerdown', { pointerId: 1, clientX: 200, clientY: 200 })
    await pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false, clientX: 400, clientY: 200 })
    await pointer(svg, 'pointermove', { pointerId: 1, clientX: 264, clientY: 232 })
    vi.spyOn(svg, 'getScreenCTM').mockReturnValue(null)
    await pointer(svg, 'pointermove', { pointerId: 2, isPrimary: false, clientX: 464, clientY: 232 })
    expect(svg.getAttribute('viewBox')).toBe(start)
    expect(svg.dataset.viewportInteraction).toBe('idle')
    vi.mocked(svg.getScreenCTM).mockRestore()

    await pointer(svg, 'pointerdown', { pointerId: 3, clientX: 200, clientY: 200 })
    vi.spyOn(svg, 'setPointerCapture').mockImplementation(() => { throw new Error('capture failed') })
    await pointer(svg, 'pointerdown', { pointerId: 4, isPrimary: false, clientX: 400, clientY: 200 })
    expect(svg.getAttribute('viewBox')).toBe(start)
    expect(svg.dataset.viewportInteraction).toBe('idle')
    expect(svg.dataset.canvasTouchCount).toBe('0')
  })

  it('rolls back and clears touch navigation on Document session replacement', async () => {
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    const startX = svg.dataset.viewportCenterX
    const startY = svg.dataset.viewportCenterY
    await pointer(svg, 'pointerdown', { pointerId: 1, clientX: 200, clientY: 200 })
    await pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false, clientX: 400, clientY: 200 })
    await pointer(svg, 'pointermove', { pointerId: 1, clientX: 264, clientY: 232 })
    await pointer(svg, 'pointermove', { pointerId: 2, isPrimary: false, clientX: 464, clientY: 232 })
    await act(async () => root.render(<EditorViewport layout={fixture()} documentSession={{ replacement: true }}
      showMoveStatus showLifecycleStatus showTouchStatus initialSelection={{ selectedKeyIds: ['a'], activeKeyId: 'a' }} />))
    const nextSvg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    expect(nextSvg.dataset.viewportInteraction).toBe('idle')
    expect(nextSvg.dataset.pointerOwner).toBe('idle')
    expect(nextSvg.dataset.canvasTouchCount).toBe('0')
    expect(nextSvg.dataset.viewportCenterX).toBe(startX)
    expect(nextSvg.dataset.viewportCenterY).toBe(startY)
  })
})
