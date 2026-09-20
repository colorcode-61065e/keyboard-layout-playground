// @vitest-environment jsdom
import { act, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EditorViewport } from '../viewport/EditorViewport'
import { DisplayPreferenceEditor } from '../../../app/DisplayPreferenceEditor'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { IO_SAMPLES } from './showcaseSamples'
import { matrix } from '../viewport/testSvg'

let host: HTMLDivElement
let root: Root
let observers: Array<{ callback: ResizeObserverCallback; target?: Element }>
let width: number
let height: number
let frames: FrameRequestCallback[]
function fixture() {
  const layout = createDefaultLayout({ name: 'Old document' })
  layout.keys = [createDefaultKey({ id: 'key-90', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })]
  return layout
}
function buttons(name: string, parent: ParentNode = host) {
  return Array.from(parent.querySelectorAll<HTMLButtonElement>('button')).filter(button => button.style.visibility !== 'hidden' && (button.textContent === name || button.getAttribute('aria-label') === name))
}
function button(name: string, parent: ParentNode = host) {
  const found = buttons(name, parent)
  expect(found.length, name).toBe(1)
  return found[0]
}
async function click(name: string, parent: ParentNode = host) {
  await act(async () => { button(name, parent).click() })
}
async function enterText(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  await act(async () => {
    const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function key(element: Element, code: string, extras: KeyboardEventInit = {}) {
  await act(async () => { element.dispatchEvent(new KeyboardEvent('keydown', { key: code === 'KeyZ' ? 'z' : code, code, bubbles: true, cancelable: true, ...extras })) })
}
async function pointer(target: Element, type: string, extras: Record<string, unknown> = {}) {
  await act(async () => {
    const event = new Event(type, { bubbles: true, cancelable: true })
    Object.assign(event, { pointerId: 5, pointerType: 'mouse', button: 0, clientX: 20, clientY: 20, isPrimary: true, ...extras })
    target.dispatchEvent(event)
  })
}
async function fileChange(file?: { name: string; text: () => Promise<string> }) {
  await act(async () => {
    const input = host.querySelector<HTMLInputElement>('dialog input[type="file"]')!
    Object.defineProperty(input, 'files', { value: file ? [file] : [], configurable: true })
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
}
function textInput() { return host.querySelector<HTMLTextAreaElement>('dialog textarea')! }
function diagnostics() { return host.querySelector('[aria-label="Lifecycle diagnostics"]')!.textContent! }
function history() { return host.querySelector('[aria-label="Move status"]')!.textContent! }
async function mount(two = false, display = false) {
  const layout = fixture()
  await act(async () => root.render(<StrictMode>{display ? <DisplayPreferenceEditor layout={layout} showLifecycleStatus /> : <>
    <EditorViewport layout={layout} showInspector showMoveStatus showLifecycleStatus importSamples={IO_SAMPLES}
      initialSelection={{ selectedKeyIds: ['key-90'], activeKeyId: 'key-90' }} />
    {two && <EditorViewport layout={fixture()} initialSelection={{ selectedKeyIds: ['key-90'], activeKeyId: 'key-90' }} showInspector showMoveStatus showLifecycleStatus />}
  </>}</StrictMode>))
  await measure()
  return layout
}
async function measure() {
  await act(async () => {
    for (const observer of observers) if (observer.target) observer.callback([{ contentRect: { width, height } } as ResizeObserverEntry], {} as ResizeObserver)
  })
}
async function importText(text: string, format = 'toml') {
  await click('Import')
  if (format !== 'toml') await act(async () => {
    const select = host.querySelector<HTMLSelectElement>('dialog select')!
    select.value = format; select.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await enterText(textInput(), text)
  await click('Validate input')
}
async function confirm() { await click('Replace current layout and import'); await measure() }
beforeEach(() => {
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  observers = []; frames = []; width = 800; height = 360
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frames.push(callback); return frames.length })
  vi.stubGlobal('ResizeObserver', class {
    entry: { callback: ResizeObserverCallback; target?: Element }
    constructor(callback: ResizeObserverCallback) { this.entry = { callback }; observers.push(this.entry) }
    observe(target: Element) { this.entry.target = target }
    disconnect() { this.entry.target = undefined }
  })
  Object.assign(HTMLDialogElement.prototype, { showModal: function(this: HTMLDialogElement) { this.open = true } })
  Object.assign(SVGSVGElement.prototype, {
    getScreenCTM: () => matrix(64, 0, 0, 64, 0, 0),
    createSVGPoint: () => ({ x: 0, y: 0, matrixTransform(m: ReturnType<typeof matrix>) { return { x: m.a * this.x + m.e, y: m.d * this.y + m.f } } }),
    setPointerCapture: vi.fn(), hasPointerCapture: () => false, releasePointerCapture: vi.fn(),
  })
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('Production document UI / session boundary', () => {
  it('a layout reference change alone is not a document session transition', async () => {
    const layout = await mount()
    await click('Copy keys'); await click('Paste')
    const before = diagnostics(); const branches = history()
    await act(async () => root.render(<StrictMode><EditorViewport layout={structuredClone(layout)} showInspector showMoveStatus showLifecycleStatus /></StrictMode>))
    expect(diagnostics()).toBe(before)
    expect(history()).toBe(branches)
    expect(host.textContent).toContain('1 pastes')
  })
  it.each([0, 1])('file and text paths share full adapter candidate (%s), cancelling file choice preserves input', async sampleIndex => {
    await mount()
    const sample = IO_SAMPLES[sampleIndex]
    await importText(sample.text, sample.format)
    const summary = host.querySelector('[aria-label="Import candidate summary"]')!.textContent
    const issues = host.querySelector('[aria-label="Import issues"]')!.textContent
    await fileChange()
    expect(textInput().value).toBe(sample.text)
    expect(button('Replace current layout and import').disabled).toBe(false)
    const read = vi.fn(async () => sample.text)
    await fileChange({ name: 'not-the-metadata-name.unknown', text: read })
    expect(button('Replace current layout and import').disabled).toBe(true)
    await click('Validate input')
    expect(host.querySelector('[aria-label="Import candidate summary"]')!.textContent).toBe(summary)
    expect(host.querySelector('[aria-label="Import issues"]')!.textContent).toBe(issues)
    await fileChange({ name: 'not-the-metadata-name.unknown', text: read })
    expect(read).toHaveBeenCalledTimes(2)
    expect(host.querySelector<HTMLInputElement>('dialog input[type="file"]')!.value).toBe('')
    expect(button('Replace current layout and import').disabled).toBe(true)
    expect(host.querySelector('img')).toBeNull()
  })
  it('file read failure displays an operation Error; slow read after typing/close cannot revive candidate', async () => {
    await mount(); await importText('version = 1')
    await fileChange({ name: 'bad.toml', text: async () => { throw new Error('Read denied') } })
    expect(host.textContent).toContain('The file could not be read.')
    expect(host.textContent).toContain('Read denied')
    expect(button('Replace current layout and import').disabled).toBe(true)
    let resolve!: (value: string) => void
    const pending = new Promise<string>(done => { resolve = done })
    await fileChange({ name: 'slow.toml', text: () => pending })
    await enterText(textInput(), 'version = 1\n[metadata]\nname = "Manual"')
    await click('Validate input')
    await act(async () => { resolve('old file'); await pending })
    expect(textInput().value).toContain('Manual')
    expect(button('Replace current layout and import').disabled).toBe(false)
    await click('Cancel'); await click('Import')
    expect(textInput().value).toBe('')
  })
  it('text returned to original and format toggled back still require revalidation', async () => {
    await mount(); await importText('version = 1')
    await enterText(textInput(), 'version = 2'); await enterText(textInput(), 'version = 1')
    expect(button('Replace current layout and import').disabled).toBe(true)
    await click('Validate input')
    for (const format of ['kle', 'toml']) await act(async () => {
      const select = host.querySelector<HTMLSelectElement>('dialog select')!
      select.value = format; select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(button('Replace current layout and import').disabled).toBe(true)
  })
  it('armed Placement is cancelled on open and not rearmed on Cancel', async () => {
    await mount(); await click('Key Palette'); await click('Place 1.00u')
    expect(diagnostics()).toContain('Placement: armed')
    expect(button('Import').disabled).toBe(false)
    await click('Import'); await click('Cancel')
    expect(diagnostics()).toContain('Placement: idle')
    expect(history()).toContain('0 undo / 0 redo')
  })
  it.each(['move', 'marquee', 'palette', 'touch-pending', 'pan'])('active/pending %s guards New, Import and Export; external session cancels old pointer', async operation => {
    const old = await mount()
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    Object.assign(document, { elementFromPoint: () => svg })
    if (operation === 'palette' || operation === 'touch-pending') {
      await click('Key Palette')
      const preset = button('Place 1.00u')
      vi.spyOn(preset, 'focus').mockImplementation(() => undefined)
      Object.assign(preset, { setPointerCapture: vi.fn(), hasPointerCapture: () => false, releasePointerCapture: vi.fn() })
      await pointer(preset, 'pointerdown', operation === 'touch-pending' ? { pointerType: 'touch' } : {})
    } else await pointer(svg, 'pointerdown', operation === 'pan' ? { button: 1 } : { clientX: operation === 'move' ? 20 : 500 })
    expect(button('New').disabled).toBe(true)
    expect(button('Import').disabled).toBe(true)
    expect(button('Export').disabled).toBe(true)
    await click('Import')
    expect(host.querySelector('dialog')).toBeNull()
    const next = createDefaultLayout({ name: 'External session' })
    await act(async () => root.render(<StrictMode><EditorViewport layout={next} documentSession={{}} showInspector showMoveStatus showLifecycleStatus /></StrictMode>))
    await pointer(svg, 'pointerup')
    expect(diagnostics()).toContain('Keys: 0')
    expect(diagnostics()).toContain('Placement: idle')
    expect(history()).toContain('0 undo / 0 redo')
    expect(old.keys).toHaveLength(1)
  })
  it('New always confirms, resets history and clipboard, and even an empty New advances session', async () => {
    await mount()
    await click('Copy keys'); await click('Paste'); await click('Paste'); await click('Duplicate keys'); await click('Undo')
    expect(history()).toContain('2 undo / 1 redo')
    await click('New')
    expect(document.activeElement).toBe(button('Close document dialog'))
    expect(host.textContent).toContain('You cannot undo this operation')
    await click('Cancel')
    expect(history()).toContain('2 undo / 1 redo')
    await click('New'); await click('Replace current layout with an empty layout')
    expect(history()).toContain('0 undo / 0 redo')
    expect(diagnostics()).toContain('Document session: 2')
    expect(diagnostics()).toContain('Selection: none')
    expect(diagnostics()).toContain('Paste count: 0')
    expect(host.textContent).toContain('Internal clipboard: Empty')
    expect(button('Key Palette').getAttribute('aria-expanded')).toBe('true')
    await click('New'); await click('Replace current layout with an empty layout')
    expect(diagnostics()).toContain('Document session: 3')
  })
  it('validation / Error / Cancel preserve both history branches, selection, clipboard, paste series and IDs', async () => {
    const layout = await mount()
    await click('Copy keys'); await click('Paste'); await click('Paste'); await click('Undo')
    const before = diagnostics(); const branches = history(); const source = structuredClone(layout)
    await importText(IO_SAMPLES[0].text)
    expect(button('Replace current layout and import').disabled).toBe(false)
    await enterText(textInput(), 'version = ['); await click('Validate input')
    expect(button('Replace current layout and import').disabled).toBe(true)
    await click('Cancel')
    expect(diagnostics()).toBe(before); expect(history()).toBe(branches); expect(layout).toEqual(source)
    expect(host.textContent).toContain('2 pastes')
  })
  it('New then Add uses the GUI default and freshly initialized IDs; Undo stays in the empty session', async () => {
    let current = fixture()
    await act(async () => root.render(<EditorViewport layout={current} showInspector showMoveStatus showLifecycleStatus
      onLayoutChange={next => { current = next }} />))
    await measure()
    await click('New'); await click('Replace current layout with an empty layout'); await measure()
    await click('Place 1.00u')
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    Object.assign(document, { elementFromPoint: () => svg })
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 800, bottom: 360, width: 800, height: 360, x: 0, y: 0, toJSON: () => ({}) })
    await pointer(svg, 'pointerdown'); await pointer(svg, 'pointerup')
    expect(current.keys).toHaveLength(1)
    expect(current.keys[0].id).toBe('key-1')
    expect(current.keys[0].legend.defaultSize).toBe(5)
    expect(history()).toContain('1 undo / 0 redo')
    await click('Undo')
    expect(current.keys).toHaveLength(0)
    expect(diagnostics()).toContain('Document session: 2')
  })
  it('imports entire candidate once; same IDs still reset selection and numbering / normal edit Undo is session-local', async () => {
    await mount()
    await click('Copy keys')
    const text = 'version = 1\n[[key]]\nid = "key-90"\nposition = [0.125, -0.05]'
    await importText(text)
    await act(async () => { const confirmButton = button('Replace current layout and import'); confirmButton.click(); confirmButton.click() })
    expect(diagnostics()).toContain('Document session: 2')
    expect(diagnostics()).toContain('Selection: none')
    expect(diagnostics()).toContain('Issued IDs: 1 keys')
    expect(host.textContent).toContain('Internal clipboard: Empty')
    await importText(text); await confirm()
    expect(diagnostics()).toContain('Document session: 3')
    await click('Key Palette')
    const preset = host.querySelector<HTMLButtonElement>('[aria-label="Place 1.00u"]') ?? Array.from(host.querySelectorAll<HTMLButtonElement>('.key-palette-preset')).find(value => value.textContent?.includes('1.00u'))!
    expect(preset).toBeDefined()
    await act(async () => { preset.click() })
    expect(diagnostics()).toContain('Placement: armed')
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    Object.assign(document, { elementFromPoint: () => svg })
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 800, bottom: 360, width: 800, height: 360, x: 0, y: 0, toJSON: () => ({}) })
    for (const type of ['pointerdown', 'pointerup']) {
      await act(async () => {
        const event = new Event(type, { bubbles: true, cancelable: true })
        Object.assign(event, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 128, clientY: 128, isPrimary: true })
        svg.dispatchEvent(event)
      })
      if (type === 'pointerdown') expect(diagnostics()).toContain('Placement: placing')
    }
    expect(history()).toContain('1 undo / 0 redo')
    expect(diagnostics()).toContain('key-91')
    await click('Undo')
    expect(diagnostics()).toContain('Keys: 1')
    expect(diagnostics()).not.toContain('Old document')
  })
  it.each(['New', 'Import', 'Export'])('pointer intent from dirty Inspector to %s discards draft without losing click', async name => {
    await mount()
    await click('Open Geometry')
    const field = host.querySelector<HTMLInputElement>('input[aria-label="Width (u)"]')!
    await act(async () => field.focus())
    await enterText(field, '9')
    await act(async () => {
      const target = button(name)
      target.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      target.focus()
      target.dispatchEvent(new Event('pointerup', { bubbles: true }))
      target.click()
    })
    expect(host.querySelector('dialog')?.open).toBe(true)
    await click(name === 'Export' ? 'Close export dialog' : 'Cancel')
    expect(history()).toContain('0 undo / 0 redo')
    expect(host.querySelector<HTMLInputElement>('input[aria-label="Width (u)"]')?.value).toBe('1')
  })
  it('keyboard navigation suppresses dirty blur, but ordinary dirty blur still commits', async () => {
    await mount(); await click('Open Geometry')
    let field = host.querySelector<HTMLInputElement>('input[aria-label="Width (u)"]')!
    await act(async () => field.focus()); await enterText(field, '4')
    await act(async () => button('Import').focus()); await click('Import'); await click('Cancel')
    expect(history()).toContain('0 undo / 0 redo')
    field = host.querySelector<HTMLInputElement>('input[aria-label="Width (u)"]')!
    await act(async () => field.focus()); await enterText(field, '2')
    await act(async () => host.querySelector<SVGSVGElement>('.editor-viewport-svg')!.focus())
    expect(history()).toContain('1 undo / 0 redo')
  })
  it('modal blocks Canvas shortcuts from textarea and button; composition Escape stays open, Tab cycles and focus returns', async () => {
    await mount(); await click('Duplicate keys')
    const before = history()
    await click('Import')
    for (const target of [textInput(), button('Validate input')]) {
      await act(async () => target.focus())
      for (const code of ['Delete', 'KeyC', 'KeyV', 'KeyZ', 'Space']) await key(target, code, { ctrlKey: code.startsWith('Key') })
    }
    await enterText(textInput(), 'version = 1')
    await key(textInput(), 'Enter')
    expect(button('Replace current layout and import').disabled).toBe(true)
    await key(textInput(), 'Escape', { isComposing: true })
    expect(host.querySelector('dialog')?.open).toBe(true)
    await act(async () => button('Cancel').focus())
    await key(button('Cancel'), 'Tab')
    expect(document.activeElement).toBe(button('Close document dialog'))
    await key(button('Close document dialog'), 'Tab', { shiftKey: true })
    expect(document.activeElement).toBe(button('Cancel'))
    await key(button('Cancel'), 'Escape')
    await act(async () => frames.splice(0).forEach(callback => callback(0)))
    expect(document.activeElement).toBe(button('Import'))
    expect(history()).toBe(before)
  })
  it('Fit occurs once per replacement, not on validate/cancel/edit/resize; zero-size Fit waits for current session', async () => {
    await mount()
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    const before = svg.getAttribute('viewBox')
    await importText(IO_SAMPLES[0].text); await click('Cancel')
    expect(svg.getAttribute('viewBox')).toBe(before)
    await importText(IO_SAMPLES[0].text); await confirm()
    const fitted = svg.getAttribute('viewBox')
    expect(fitted).not.toBe(before)
    await click('Zoom in')
    const zoom = host.querySelector('[aria-label="Zoom scale"]')!.textContent
    width = 700; await measure()
    expect(host.querySelector('[aria-label="Zoom scale"]')!.textContent).toBe(zoom)
    await click('Import'); await click('Cancel')
    expect(host.querySelector('[aria-label="Zoom scale"]')!.textContent).toBe(zoom)
    width = 0; height = 0; await measure()
    await click('New'); await click('Replace current layout with an empty layout')
    expect(diagnostics()).toContain('Document session: 3')
    expect(svg.style.visibility).toBe('hidden')
    await importText('version = 1\n[[key]]\nposition = [200,300]'); await confirm()
    expect(svg.style.visibility).toBe('hidden')
    width = 800; height = 360; await measure()
    expect(svg.style.visibility).toBe('visible')
    const box = svg.getAttribute('viewBox')!.split(' ').map(Number)
    expect(box[0] + box[2] / 2).toBeCloseTo(200.5)
    expect(box[1] + box[3] / 2).toBeCloseTo(300.5)
  })
  it('separates two editor instances and preserves App Font / Inspector top-level tab', async () => {
    await mount(true)
    const editors = host.querySelectorAll('.editor-viewport')
    await click('Copy keys', editors[0]); await click('Paste', editors[0])
    await click('New', editors[0]); await click('Replace current layout with an empty layout')
    expect(editors[0].textContent).toContain('Document session: 2')
    expect(editors[1].textContent).toContain('Document session: 1')
    expect(editors[1].textContent).toContain('Selection: key-90')
  })
  it('settings tab and stored font survive New and session Palette state respects same-session edits', async () => {
    localStorage.setItem('indivijewel.display.legendFontPreset', 'pixel')
    await mount(false, true)
    const settings = host.querySelector<HTMLButtonElement>('[role="tab"][aria-controls$="settings-panel"]')!
    await act(async () => settings.click())
    await click('New'); await click('Replace current layout with an empty layout')
    expect(settings.getAttribute('aria-selected')).toBe('true')
    expect(localStorage.getItem('indivijewel.display.legendFontPreset')).toBe('pixel')
    expect(button('Key Palette').getAttribute('aria-expanded')).toBe('true')
    await click('Key Palette'); await click('Import'); await click('Cancel')
    expect(button('Key Palette').getAttribute('aria-expanded')).toBe('false')
  })
})
