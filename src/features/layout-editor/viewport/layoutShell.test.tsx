// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { SelectionState } from '../../../core/editor/selectionState'
import { appI18n } from '../../../app/i18n/i18n'
import { EditorViewport } from './EditorViewport'

const fixture = () => {
  const layout = createDefaultLayout({ name: 'Layout shell' })
  layout.keys = [
    createDefaultKey({ id: 'a', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } }),
    createDefaultKey({ id: 'b', position: { x: 2, y: 0 }, primary: { width: 1, height: 1 } }),
  ]
  return layout
}

function staticShell(selection: SelectionState, showInspector: boolean) {
  const host = document.createElement('div')
  host.innerHTML = renderToStaticMarkup(<EditorViewport layout={fixture()} initialSelection={selection} showInspector={showInspector}
    showSelectionStatus showMoveStatus showTransformStatus showLifecycleStatus showTouchStatus />)
  return host.querySelector<HTMLElement>('.editor-viewport')!
}

describe('Phase 15A production Editor layout shell', () => {
  it.each([
    { label: 'empty', selection: { selectedKeyIds: [] }, rows: 0 },
    { label: 'single', selection: { selectedKeyIds: ['a'], activeKeyId: 'a' }, rows: 6 },
    { label: 'multi', selection: { selectedKeyIds: ['a', 'b'], activeKeyId: 'a' }, rows: 5 },
  ])('keeps Canvas → Inspector → Secondary DOM and focus order for $label selection', ({ selection, rows }) => {
    const shell = staticShell(selection, true)
    const [main, inspector, secondary] = Array.from(shell.children).filter(child => !child.matches('dialog'))
    expect(main.classList.contains('editor-viewport-main')).toBe(true)
    expect(inspector.classList.contains('key-inspector')).toBe(true)
    expect(secondary.classList.contains('editor-secondary-controls')).toBe(true)
    const region = main.lastElementChild as HTMLElement
    expect(region.classList.contains('canvas-region')).toBe(true)
    const canvas = region.querySelector<SVGSVGElement>(':scope > .editor-viewport-svg')!
    expect(canvas.classList.contains('editor-viewport-svg')).toBe(true)
    expect(region.querySelector(':scope > .canvas-hud')).not.toBeNull()
    expect(canvas.querySelector('.canvas-hud')).toBeNull()
    expect(inspector.querySelectorAll('.selection-overview-row')).toHaveLength(rows)
    expect(region.querySelector('.hud-zoom')).not.toBeNull()
    expect(region.querySelector('.history-controls')).not.toBeNull()
    expect(region.querySelector('.hud-transform') === null).toBe(selection.selectedKeyIds.length === 0)
    expect(secondary.querySelector('.hud-zoom, .hud-transform')).toBeNull()
    expect(secondary.querySelector('.move-status')?.textContent).toContain('History: 0 undo / 0 redo')
    expect(secondary.querySelector('.lifecycle-diagnostics')).not.toBeNull()
    expect(secondary.querySelector('.touch-diagnostics')).not.toBeNull()
    const help = secondary.querySelector('.viewport-help')!
    expect(canvas.getAttribute('aria-describedby')).toBe(help.id)
    const focusable = Array.from(shell.querySelectorAll('button, svg[tabindex="0"]'))
    expect(focusable.indexOf(canvas)).toBeLessThan(focusable.indexOf(region.querySelector('.hud-multi button')!))
    expect(focusable.indexOf(region.querySelector('.hud-multi button')!)).toBeLessThan(focusable.indexOf(inspector.querySelector('[role="tab"]')!))
  })

  it('keeps Canvas → Secondary controls in Inspector-free Showcases', () => {
    const shell = staticShell({ selectedKeyIds: [] }, false)
    expect(Array.from(shell.children, child => child.className)).toEqual(['editor-viewport-main', 'editor-secondary-controls'])
    expect(shell.querySelector('.editor-viewport-main')!.lastElementChild).toBe(shell.querySelector('.canvas-region'))
    expect(shell.querySelector('.key-inspector')).toBeNull()
    expect(shell.querySelector('.canvas-region .hud-zoom')).not.toBeNull()
  })
})

let host: HTMLDivElement
let root: Root
let observers: Array<{ callback: ResizeObserverCallback; target?: Element }>

function button(name: string) {
  const found = Array.from(host.querySelectorAll<HTMLButtonElement>('button'))
    .filter(item => item.getAttribute('aria-label') === name || item.textContent === name)
  expect(found, name).toHaveLength(1)
  return found[0]
}
async function click(name: string) { await act(async () => button(name).click()) }

beforeEach(async () => {
  host = document.createElement('div'); document.body.append(host); root = createRoot(host); observers = []
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class {
    entry: { callback: ResizeObserverCallback; target?: Element }
    constructor(callback: ResizeObserverCallback) { this.entry = { callback }; observers.push(this.entry) }
    observe(target: Element) { this.entry.target = target }
    disconnect() { this.entry.target = undefined }
  })
  Object.assign(HTMLDialogElement.prototype, {
    showModal: function(this: HTMLDialogElement) { this.open = true },
    close: function(this: HTMLDialogElement) { this.open = false },
  })
  await act(async () => { await appI18n.changeLanguage('en') })
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('keeps moved Zoom / Fit / Transform / History working and all three Editor regions inert during a modal', async () => {
  await act(async () => root.render(<EditorViewport layout={fixture()} showInspector showMoveStatus
    initialSelection={{ selectedKeyIds: ['a'], activeKeyId: 'a' }} />))
  await act(async () => observers.forEach(observer => observer.target && observer.callback([
    { contentRect: { width: 800, height: 400 } } as ResizeObserverEntry,
  ], {} as ResizeObserver)))
  const canvas = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
  const inspector = host.querySelector<HTMLElement>('.key-inspector')!
  const main = host.querySelector<HTMLElement>('.editor-viewport-main')!
  const secondary = host.querySelector<HTMLElement>('.editor-secondary-controls')!
  const initialScale = Number(canvas.dataset.viewportPixelsPerU)
  await click('Zoom in')
  expect(Number(canvas.dataset.viewportPixelsPerU)).toBeGreaterThan(initialScale)
  await click('Fit layout')
  expect(Number(canvas.dataset.viewportPixelsPerU)).toBeGreaterThan(0)
  await click('Rotate')
  expect(button('Rotate').getAttribute('aria-pressed')).toBe('true')
  await click('Copy keys')
  expect(main.textContent).toContain('1 key copied to the internal clipboard.')
  expect(main.textContent).not.toContain('Internal clipboard:')
  await click('Duplicate keys')
  expect(secondary.querySelector('.move-status')!.textContent).toContain('History: 1 undo / 0 redo')
  await click('Undo')
  expect(secondary.querySelector('.move-status')!.textContent).toContain('History: 0 undo / 1 redo')
  await click('Redo')
  expect(secondary.querySelector('.move-status')!.textContent).toContain('History: 1 undo / 0 redo')
  const tab = inspector.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')!
  await click('New')
  expect(host.querySelector('dialog')).not.toBeNull()
  for (const region of [main, inspector, secondary]) expect(region.hasAttribute('inert')).toBe(true)
  expect(canvas.getAttribute('aria-describedby')).toBe(secondary.querySelector('.viewport-help')!.id)
  await click('Cancel')
  for (const region of [main, inspector, secondary]) expect(region.hasAttribute('inert')).toBe(false)
  expect(inspector.querySelector('[role="tab"][aria-selected="true"]')).toBe(tab)
  expect(secondary.querySelector('.move-status')!.textContent).toContain('History: 1 undo / 0 redo')
})
