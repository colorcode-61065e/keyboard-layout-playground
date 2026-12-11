// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ResizeSeparator } from './ResizeSeparator'
import { useSplitPosition, type SplitOrientation } from './useSplitPosition'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const KEY = 'test-split'
let host: HTMLDivElement
let root: Root
let extent = 1008
beforeEach(() => {
  extent = 1008
  window.localStorage.clear()
  vi.stubGlobal('ResizeObserver', class {
    readonly callback: ResizeObserverCallback
    constructor(callback: ResizeObserverCallback) { this.callback = callback }
    observe() { this.callback([{ contentRect: { width: extent, height: extent } } as ResizeObserverEntry], this as unknown as ResizeObserver) }
    unobserve() {}
    disconnect() {}
  })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function Harness({ orientation, storageKey = KEY }: { orientation: SplitOrientation; storageKey?: string }) {
  const [setContainer, split] = useSplitPosition({ storageKey, initial: .36, minPx: 100, gripPx: 8, orientation })
  return <div ref={setContainer} data-fraction={split.fraction}>
    <h2 id="primary">Preview</h2><div id="pane" />
    <ResizeSeparator split={split} labelledBy="primary" controls="pane" />
  </div>
}
const render = (orientation: SplitOrientation, storageKey?: string) =>
  act(() => root.render(<Harness orientation={orientation} storageKey={storageKey} />))
const grip = () => host.querySelector<HTMLElement>('[role="separator"]')!
const key = (name: string) => act(() => { grip().dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true })) })

describe('the grip between two panes', () => {
  it('is a focusable separator named after the primary pane, with its share as the value', () => {
    render('horizontal')
    expect(grip().tabIndex).toBe(0)
    expect(grip().getAttribute('aria-orientation')).toBe('horizontal')
    expect(grip().getAttribute('aria-labelledby')).toBe('primary')
    expect(grip().getAttribute('aria-controls')).toBe('pane')
    expect(grip().getAttribute('aria-valuenow')).toBe('36')
    // 100px of the 1000px beside the grip.
    expect(grip().getAttribute('aria-valuemin')).toBe('10')
    expect(grip().getAttribute('aria-valuemax')).toBe('90')
  })

  it('moves with the arrow keys along its axis, Page Up / Down, Home and End, and remembers where', () => {
    render('horizontal')
    key('ArrowDown')
    expect(grip().getAttribute('aria-valuenow')).toBe('38')
    key('ArrowLeft')
    expect(grip().getAttribute('aria-valuenow')).toBe('38')
    key('ArrowUp')
    key('ArrowUp')
    expect(grip().getAttribute('aria-valuenow')).toBe('34')
    key('PageDown')
    expect(grip().getAttribute('aria-valuenow')).toBe('44')
    key('End')
    expect(grip().getAttribute('aria-valuenow')).toBe('90')
    key('Home')
    expect(grip().getAttribute('aria-valuenow')).toBe('10')
    expect(window.localStorage.getItem(KEY)).toBe('0.1')
    act(() => root.unmount())
    root = createRoot(host)
    render('horizontal')
    expect(grip().getAttribute('aria-valuenow')).toBe('10')
  })

  it('uses left and right for a vertical grip', () => {
    render('vertical')
    expect(grip().getAttribute('aria-orientation')).toBe('vertical')
    key('ArrowRight')
    expect(grip().getAttribute('aria-valuenow')).toBe('38')
    key('ArrowDown')
    expect(grip().getAttribute('aria-valuenow')).toBe('38')
  })

  it('follows a dragging pointer, within the limits', () => {
    render('horizontal')
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      { top: 0, left: 0, right: 1008, bottom: 1008, width: 1008, height: 1008, x: 0, y: 0, toJSON: () => ({}) })
    const pointer = (type: string, clientY: number) => act(() => {
      const event = new Event(type, { bubbles: true, cancelable: true })
      Object.assign(event, { pointerId: 3, button: 0, clientX: 0, clientY })
      grip().dispatchEvent(event)
    })
    pointer('pointerdown', 364)
    pointer('pointermove', 504)
    expect(grip().getAttribute('aria-valuenow')).toBe('50')
    pointer('pointermove', 2000)
    expect(grip().getAttribute('aria-valuenow')).toBe('90')
    pointer('pointerup', 2000)
    pointer('pointermove', 304)
    expect(grip().getAttribute('aria-valuenow')).toBe('90')
  })

  it('keeps each position under its own key, such as phone and PC', () => {
    window.localStorage.setItem('other', '0.6')
    render('horizontal')
    expect(grip().getAttribute('aria-valuenow')).toBe('36')
    render('vertical', 'other')
    expect(grip().getAttribute('aria-valuenow')).toBe('60')
  })
})
