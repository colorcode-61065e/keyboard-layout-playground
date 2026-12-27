// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LayoutEditorPage } from './LayoutEditorPage'
import { writeEditorSessionRecovery } from './editorSessionRecovery'
import { VALIDATION_DELAY_MS } from '../features/layout-editor/io/importSession'
import { appI18n } from '../shared/i18n/i18n'
import { tomlHandoffUrl } from '../shared/tomlHandoff'
import { createInitialLayout } from '../features/layout-editor/editor/initialLayout'
import { EditorViewport } from '../features/layout-editor/viewport/EditorViewport'
import { createDefaultKey, createDefaultLayout } from '../core/model/defaults'
import { fitViewportToBounds } from '../core/viewport/viewport'

// The real fit, observed: every path below must reach the same function as the Fit layout button.
vi.mock('../core/viewport/viewport', async original => {
  const actual = await original<typeof import('../core/viewport/viewport')>()
  return { ...actual, fitViewportToBounds: vi.fn(actual.fitViewportToBounds) }
})
const fit = vi.mocked(fitViewportToBounds)

// Keys far from the origin, rotated, so a fitted canvas is centred well away from the default view.
const TOML = 'version = 1\n\n[[run]]\nstart = [20, 30]\nrotation = 30\nswitch_mount = "mx"\nkeys = ["A", "B", "C"]\n'

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let observers: Array<{ callback: ResizeObserverCallback; target?: Element }>

async function measure(width = 800, height = 360) {
  await act(async () => {
    for (const observer of observers) {
      if (observer.target) observer.callback([{ contentRect: { width, height } } as ResizeObserverEntry], {} as ResizeObserver)
    }
  })
}
async function render(node: React.ReactNode) { await act(async () => { root.render(node) }) }
function button(name: string) {
  const found = [...host.querySelectorAll<HTMLButtonElement>('button')]
    .find(item => item.textContent === name || item.getAttribute('aria-label') === name)
  if (!found) throw new Error('missing button ' + name)
  return found
}
async function click(name: string) { await act(async () => { button(name).click() }) }
async function importText(text: string, format: 'toml' | 'kle') {
  await click('File'); await click('Import…')
  await act(async () => {
    // The format is a radio button now: choosing it is a click.
    host.querySelector<HTMLInputElement>(`dialog input[type="radio"][value="${format}"]`)!.click()
    const area = host.querySelector<HTMLTextAreaElement>('dialog textarea')!
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(area, text)
    area.dispatchEvent(new Event('input', { bubbles: true }))
  })
  // The text is validated once the typing has rested.
  await act(async () => { await new Promise(resolve => setTimeout(resolve, VALIDATION_DELAY_MS + 20)) })
  await click('Replace current layout and import')
}
/** Centre of the canvas viewBox in world units. */
function viewCentre() {
  const [x, y, width, height] = host.querySelector('.editor-viewport-svg')!.getAttribute('viewBox')!.split(' ').map(Number)
  return { x: x + width / 2, y: y + height / 2 }
}

beforeEach(async () => {
  await appI18n.changeLanguage('en')
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  observers = []
  fit.mockClear()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('requestAnimationFrame', () => 0)
  vi.stubGlobal('ResizeObserver', class {
    entry: { callback: ResizeObserverCallback; target?: Element }
    constructor(callback: ResizeObserverCallback) { this.entry = { callback }; observers.push(this.entry) }
    observe(target: Element) { this.entry.target = target }
    unobserve() {}
    disconnect() { this.entry.target = undefined }
  })
  Object.assign(HTMLDialogElement.prototype, { showModal: function(this: HTMLDialogElement) { this.open = true } })
  window.history.replaceState(null, '', '/')
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  window.sessionStorage.clear()
  window.history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
})

describe('Fit layout after an import', () => {
  it('fits TOML loaded straight from the guide, once the canvas has its first size', async () => {
    window.history.replaceState(null, '', tomlHandoffUrl('/', TOML))
    await render(<LayoutEditorPage />)
    // Before the canvas is measured the fit would use the placeholder size, so it waits.
    expect(fit).not.toHaveBeenCalled()
    await measure()
    expect(fit).toHaveBeenCalledTimes(1)
    expect(viewCentre().x).toBeGreaterThan(15)
    expect(viewCentre().y).toBeGreaterThan(25)
    await measure(700, 300)
    expect(fit).toHaveBeenCalledTimes(1)
  })

  it('fits guide TOML confirmed in the Import dialog over work in progress', async () => {
    writeEditorSessionRecovery(createInitialLayout())
    window.history.replaceState(null, '', tomlHandoffUrl('/', TOML))
    await render(<LayoutEditorPage />)
    await measure()
    expect(fit).not.toHaveBeenCalled()
    await click('Replace current layout and import')
    await measure()
    expect(fit).toHaveBeenCalledTimes(1)
    expect(viewCentre().x).toBeGreaterThan(15)
  })

  it.each([
    ['loaded straight away', false],
    ['confirmed in the Import dialog', true],
  ] as const)('fits guide TOML received by an open tab and %s', async (_, working) => {
    if (working) writeEditorSessionRecovery(createInitialLayout())
    await render(<LayoutEditorPage />)
    await measure()
    expect(fit).not.toHaveBeenCalled()
    await act(async () => {
      window.history.pushState(null, '', tomlHandoffUrl('/', TOML))
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    if (working) await click('Replace current layout and import')
    await measure()
    expect(fit).toHaveBeenCalledTimes(1)
    expect(viewCentre().x).toBeGreaterThan(15)
  })

  it.each([
    ['KLP TOML', 'toml', TOML],
    ['KLE JSON', 'kle', '[[{"r":30,"rx":20,"ry":30},"A","B","C"]]'],
  ] as const)('fits %s imported from the menu', async (_, format, text) => {
    await render(<LayoutEditorPage />)
    await measure()
    await importText(text, format)
    await measure()
    expect(fit).toHaveBeenCalledTimes(1)
    expect(viewCentre().x).toBeGreaterThan(15)
  })

  it('keeps the view of a layout restored from this tab', async () => {
    const restored = createInitialLayout()
    restored.keys = restored.keys.map(key => ({ ...key, position: { x: key.position.x + 40, y: key.position.y + 40 } }))
    writeEditorSessionRecovery(restored)
    await render(<LayoutEditorPage />)
    await measure()
    expect(fit).not.toHaveBeenCalled()
  })

  it('keeps the view through Undo and Redo', async () => {
    const layout = createDefaultLayout({ name: 'Edit' })
    layout.keys = [createDefaultKey({ id: 'key-1', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })]
    await render(<EditorViewport layout={layout} initialSelection={{ selectedKeyIds: ['key-1'], activeKeyId: 'key-1' }} showInspector />)
    await measure()
    await click('Copy keys'); await click('Duplicate keys')
    const before = host.querySelector('.editor-viewport-svg')!.getAttribute('viewBox')
    await click('Undo'); await click('Redo')
    expect(fit).not.toHaveBeenCalled()
    expect(host.querySelector('.editor-viewport-svg')!.getAttribute('viewBox')).toBe(before)
  })
})
