// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { EditorViewport } from '../viewport/EditorViewport'
import { matrix } from '../viewport/testSvg'

let host: HTMLDivElement
let root: Root
let observers: Array<{ callback: ResizeObserverCallback; target?: Element }>

const pointer = async (target: Element, type: string, extras: Record<string, unknown> = {}) => {
  await act(async () => {
    const event = new Event(type, { bubbles: true, cancelable: true })
    Object.assign(event, { pointerId: 1, pointerType: 'touch', button: 0, buttons: type === 'pointerup' ? 0 : 1,
      clientX: 32, clientY: 32, isPrimary: true, ...extras })
    target.dispatchEvent(event)
  })
}
const fixture = () => {
  const layout = createDefaultLayout({ name: 'Touch ownership' })
  layout.keys = [
    createDefaultKey({ id: 'a', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } }),
    createDefaultKey({ id: 'b', position: { x: 2, y: 0 }, primary: { width: 1, height: 1 } }),
  ]
  return layout
}
const diagnostics = () => host.querySelector('[aria-label="Touch interaction diagnostics"]')!.textContent!

beforeEach(async () => {
  host = document.createElement('div'); document.body.append(host); root = createRoot(host); observers = []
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
    setPointerCapture: vi.fn(), hasPointerCapture: () => false, releasePointerCapture: vi.fn(),
  })
  await act(async () => root.render(<EditorViewport layout={fixture()} showMoveStatus showLifecycleStatus showTouchStatus
    initialSelection={{ selectedKeyIds: ['a'], activeKeyId: 'a' }} />))
  await act(async () => observers.forEach(observer => observer.target && observer.callback([
    { contentRect: { width: 800, height: 400 } } as ResizeObserverEntry,
  ], {} as ResizeObserver)))
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('production EditorViewport touch ownership', () => {
  it('preempts an unselected Pending Move, restores Selection, and does not move the viewport or document', async () => {
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    const initialViewBox = svg.getAttribute('viewBox')
    await pointer(svg, 'pointerdown', { pointerId: 1, clientX: 160, clientY: 32 })
    expect(host.querySelector('[aria-label="Lifecycle diagnostics"]')!.textContent).toContain('Selection: b')
    await pointer(svg, 'pointerdown', { pointerId: 2, isPrimary: false, clientX: 500, clientY: 250 })
    expect(host.querySelector('[aria-label="Lifecycle diagnostics"]')!.textContent).toContain('Selection: a')
    expect(diagnostics()).toContain('Owner: touch navigation pending')
    expect(diagnostics()).toContain('Active canvas touches: 2')
    expect(diagnostics()).toContain('Viewport: touch navigation pending')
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
    const palette = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(button => button.textContent === 'Key Palette')!
    await act(async () => palette.click())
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
})
