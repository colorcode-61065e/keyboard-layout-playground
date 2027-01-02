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
import { templateLayout } from '../templates/templateFixture'
import { COMPOSING_VALIDATION_DELAY_MS, VALIDATION_DELAY_MS } from './importSession'
import { appI18n } from '../../../shared/i18n/i18n'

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
  const action = { New: 'New', Import: 'Import…', Export: 'Export…' }[name]
  if (action) await act(async () => button('File', parent).click())
  await act(async () => { button(action ?? name, parent).click() })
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
/** Lets the text just typed rest for as long as its validation waits. */
async function rest() { await act(async () => { vi.advanceTimersByTime(VALIDATION_DELAY_MS) }) }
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
    // The format is a radio button now: choosing it is a click.
    host.querySelector<HTMLInputElement>(`dialog input[type="radio"][value="${format}"]`)!.click()
  })
  await enterText(textInput(), text)
  await rest()
}
async function confirm() { await click('Replace current layout and import'); await measure() }
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  await appI18n.changeLanguage('en')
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
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('Production document UI / session boundary', () => {
  it('closes an open menu on external session replacement and keeps locale-only changes non-destructive', async () => {
    const layout = await mount()
    const before = history()
    await click('File')
    expect(button('File').getAttribute('aria-expanded')).toBe('true')
    await act(async () => appI18n.changeLanguage('ja'))
    expect(host.querySelector<HTMLButtonElement>('.document-menu-trigger')?.getAttribute('aria-expanded')).toBe('true')
    expect(history()).toBe(before)
    await act(async () => root.render(<EditorViewport layout={layout} documentSession={{}} showInspector showMoveStatus showLifecycleStatus />))
    expect(host.querySelector<HTMLButtonElement>('.document-menu-trigger')?.getAttribute('aria-expanded')).toBe('false')
    expect(host.querySelector<HTMLButtonElement>('.document-menu-trigger')?.getAttribute('aria-label')).toBe('ファイル')
  })
  it('traps Template chooser focus, honors Escape, and returns to the persistent menu trigger', async () => {
    await mount()
    await click('File'); await click('New from template…')
    expect(host.querySelector<HTMLDialogElement>('.template-dialog')?.open).toBe(true)
    const close = button('Close dialog')
    expect(document.activeElement).toBe(close)
    await act(async () => button('Cancel').focus())
    await key(button('Cancel'), 'Tab')
    expect(document.activeElement).toBe(close)
    await key(close, 'Tab', { shiftKey: true })
    expect(document.activeElement).toBe(button('Cancel'))
    await key(button('Cancel'), 'Escape')
    expect(host.querySelector('.template-dialog')).toBeNull()
    await act(async () => frames.splice(0).forEach(callback => callback(0)))
    expect(document.activeElement).toBe(button('File'))
  })
  it('offers every template at each pitch, keeps the choice across pitches, and starts at 1u again on reopen', async () => {
    await mount()
    await click('File'); await click('New from template…')
    const dialog = host.querySelector<HTMLDialogElement>('.template-dialog')!
    const pitches = () => Array.from(host.querySelectorAll<HTMLInputElement>('.layout-template-pitch input'))
    const cards = () => Array.from(host.querySelectorAll<HTMLInputElement>('.layout-template-card input'))
    const previews = () => Array.from(dialog.querySelectorAll('.layout-template-preview'), svg => svg.getAttribute('viewBox'))
    expect(dialog.querySelector('[role="tab"], [role="tablist"], [role="tabpanel"]')).toBeNull()
    expect(dialog.querySelector('.layout-template-pitch legend')?.textContent).toBe('Template pitch')
    expect(pitches().map(input => [input.value, input.checked])).toEqual([['1u', true], ['17mm', false], ['16mm', false]])
    const names = ['60% ANSI', '65% ANSI', '75% ANSI', 'TKL ANSI', 'Full-size ANSI', 'Full-size ISO (JP)', '65% Split column-staggered', '65% Ortholinear',
      'HHKB English layout', 'HHKB Japanese layout', 'Lofree Flow Lite2 84 ANSI', 'Lofree Flow Lite2 84 JIS',
      'Lofree Flow Lite2 100 ANSI', 'Lofree Flow Lite2 100 JIS', 'Jiffy75 LP', 'Cornix LP']
    const sections = Array.from(dialog.querySelectorAll('[role="radiogroup"] [role="group"]'))
    const named = (section: Element, attribute: string) => dialog.querySelector(`[id="${section.getAttribute(attribute)}"]`)?.textContent
    expect(sections.map(section => [named(section, 'aria-labelledby'), section.querySelectorAll('input').length])).toEqual([['Generic', 8], ['Products', 8]])
    expect(sections.map(section => named(section, 'aria-describedby'))).toEqual([undefined, 'Unofficial templates based on the layout of each product.'])
    expect(cards().map(input => input.getAttribute('aria-label'))).toEqual(names.map(name => `${name}, 1u`))
    expect(cards().filter(input => input.checked)).toEqual([])
    expect(button('Create from template').disabled).toBe(true)
    const before = cards(), atFirst = previews()
    await act(async () => before[0].click())
    for (const index of [2, 1]) {
      const pitch = pitches()[index]
      await act(async () => { pitch.focus(); pitch.click() })
      // The same elements stay, and with them the focus and the scroll position.
      expect(document.activeElement).toBe(pitch)
      expect(cards()).toEqual(before)
      expect(cards().map(input => input.getAttribute('aria-label'))).toEqual(names.map(name => `${name}, ${pitch.value}`))
      expect(cards().filter(input => input.checked).map(input => input.value)).toEqual(['ansi-60'])
      expect(button('Create from template').disabled).toBe(false)
      previews().forEach((viewBox, card) => expect(viewBox).not.toBe(atFirst[card]))
    }
    await click('Cancel')
    await click('File'); await click('New from template…')
    expect(pitches().map(input => input.checked)).toEqual([true, false, false])
    expect(cards().filter(input => input.checked)).toEqual([])
    expect(button('Create from template').disabled).toBe(true)
  // Draws all the previews four times.
  }, 20000)
  it('chooses a Layout Template without touching the document until one confirmed replacement', async () => {
    let current = fixture()
    const changes = vi.fn((next: typeof current) => { current = next })
    await act(async () => root.render(<EditorViewport layout={current} showInspector showMoveStatus showLifecycleStatus
      initialSelection={{ selectedKeyIds: ['key-90'], activeKeyId: 'key-90' }} onLayoutChange={changes} />))
    await measure()
    await click('Copy keys'); await click('Duplicate keys'); await click('Undo')
    changes.mockClear()
    await click('File'); await click('New from template…')
    expect(host.querySelector('.document-menu-trigger')?.getAttribute('aria-expanded')).toBe('false')
    const dialog = host.querySelector<HTMLDialogElement>('.template-dialog')!
    expect(dialog.open).toBe(true)
    expect(dialog.querySelectorAll('.layout-template-card input[type="radio"]')).toHaveLength(16)
    expect(dialog.querySelectorAll('.layout-template-preview')).toHaveLength(16)
    expect(dialog.textContent).toContain('You cannot undo this operation')
    expect(button('Create from template').disabled).toBe(true)
    expect(current.keys).toHaveLength(1)
    await click('Cancel')
    expect(changes).not.toHaveBeenCalled()
    expect(history()).toContain('0 undo / 1 redo')
    await click('File'); await click('New from template…')
    const radio = host.querySelector<HTMLInputElement>('input[value="ansi-65"]')!
    await act(async () => radio.click())
    expect(radio.checked).toBe(true)
    expect(host.querySelectorAll('.layout-template-card input:checked')).toHaveLength(1)
    expect(button('Create from template').disabled).toBe(false)
    await act(async () => { const action = button('Create from template'); action.click(); action.click() })
    expect(changes).toHaveBeenCalledTimes(1)
    expect(current.keys).toHaveLength(68)
    expect(current.metadata.name).toBe('')
    expect(diagnostics()).toContain('Document session: 2')
    expect(diagnostics()).toContain('Selection: none')
    expect(diagnostics()).toContain('Copied keys: Empty')
    expect(history()).toContain('0 undo / 0 redo')
    expect(button('Add object').getAttribute('aria-expanded')).toBe('false')
    await act(async () => frames.splice(0).forEach(callback => callback(0)))
    expect(document.activeElement).toBe(button('File'))
    await click('Add object'); await click('Place 1.00u')
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    Object.assign(document, { elementFromPoint: () => svg })
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 800, bottom: 360, width: 800, height: 360, x: 0, y: 0, toJSON: () => ({}) })
    await pointer(svg, 'pointerdown'); await pointer(svg, 'pointerup')
    expect(current.keys.at(-1)?.id).toBe('key-69')
  })
  it('creates the chosen product template at the chosen pitch', async () => {
    let current = fixture()
    await act(async () => root.render(<EditorViewport layout={current} onLayoutChange={next => { current = next }} />))
    await measure()
    await click('File'); await click('New from template…')
    await act(async () => host.querySelector<HTMLInputElement>('.template-dialog input[value="cornix-lp"]')!.click())
    await act(async () => host.querySelector<HTMLInputElement>('.template-dialog input[value="17mm"]')!.click())
    await click('Create from template')
    expect(current).toEqual(templateLayout('cornix-lp', '17mm'))
  })
  it('applies a narrow-pitch Template through the same one-shot replacement boundary', async () => {
    let current = fixture()
    const changes = vi.fn((next: typeof current) => { current = next })
    await act(async () => root.render(<EditorViewport layout={current} showInspector showMoveStatus showLifecycleStatus
      initialSelection={{ selectedKeyIds: ['key-90'], activeKeyId: 'key-90' }} onLayoutChange={changes} />))
    await measure()
    await click('Copy keys'); await click('Duplicate keys'); await click('Undo')
    changes.mockClear()
    await click('File'); await click('New from template…')
    await act(async () => host.querySelector<HTMLInputElement>('.template-dialog input[value="split-65"]')!.click())
    await act(async () => host.querySelector<HTMLInputElement>('.template-dialog input[value="16mm"]')!.click())
    expect(current.keys).toHaveLength(1)
    await act(async () => { const action = button('Create from template'); action.click(); action.click() })
    expect(changes).toHaveBeenCalledTimes(1)
    expect(current.keys).toHaveLength(66)
    expect(current.editor.gridSpacing).toEqual({ x: .21, y: .21 })
    expect(new Set(current.keys.map(key => key.shape.primary.width))).toEqual(new Set([.84]))
    expect(diagnostics()).toContain('Selection: none')
    expect(diagnostics()).toContain('Copied keys: Empty')
    expect(history()).toContain('0 undo / 0 redo')
    expect(diagnostics()).toContain('Document session: 2')
    await click('Add object'); await click('Place 1.00u')
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    Object.assign(document, { elementFromPoint: () => svg })
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 800, bottom: 360, width: 800, height: 360, x: 0, y: 0, toJSON: () => ({}) })
    await pointer(svg, 'pointerdown'); await pointer(svg, 'pointerup')
    expect(current.keys.at(-1)?.id).toBe('key-67')
  })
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
    const summary = host.querySelector('[aria-label="Summary of what will be imported"]')!.textContent
    const issues = host.querySelector('[aria-label="Import issues"]')!.textContent
    await fileChange()
    expect(textInput().value).toBe(sample.text)
    expect(button('Replace current layout and import').disabled).toBe(false)
    const read = vi.fn(async () => sample.text)
    await fileChange({ name: 'not-the-metadata-name.unknown', text: read })
    expect(button('Replace current layout and import').disabled).toBe(false)
    expect(host.querySelector('[aria-label="Summary of what will be imported"]')!.textContent).toBe(summary)
    expect(host.querySelector('[aria-label="Import issues"]')!.textContent).toBe(issues)
    await fileChange({ name: 'not-the-metadata-name.unknown', text: read })
    expect(read).toHaveBeenCalledTimes(2)
    expect(host.querySelector<HTMLInputElement>('dialog input[type="file"]')!.value).toBe('')
    expect(button('Replace current layout and import').disabled).toBe(false)
    expect(host.querySelector('img')).toBeNull()
  })
  it('accepts both .klp.toml and .toml files for KLP TOML import', async () => {
    await mount(); await importText('version = 1')
    expect(host.querySelector<HTMLInputElement>('dialog input[type="file"]')!.accept.split(','))
      .toEqual(expect.arrayContaining(['.klp.toml', '.toml']))
    for (const name of ['foo.klp.toml', 'bar.toml']) {
      await fileChange({ name, text: async () => `version = 1\n[metadata]\nname = "${name}"` })
      expect(textInput().value).toContain(`name = "${name}"`)
      expect(host.textContent).toContain(name)
    }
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
    await rest()
    await act(async () => { resolve('old file'); await pending })
    expect(textInput().value).toContain('Manual')
    expect(button('Replace current layout and import').disabled).toBe(false)
    await click('Cancel'); await click('Import')
    expect(textInput().value).toBe('')
  })
  it('marks the layout text as an error after a failed validation, until it is edited', async () => {
    await mount(); await importText('[["Q"', 'kle')
    expect(textInput().getAttribute('aria-invalid')).toBe('true')
    await enterText(textInput(), '[["Q"]]')
    expect(textInput().hasAttribute('aria-invalid')).toBe(false)
    await rest()
    expect(textInput().hasAttribute('aria-invalid')).toBe(false)
  })
  it('text returned to original is validated anew, and a format change at once', async () => {
    await mount(); await importText('version = 1')
    await enterText(textInput(), 'version = 2'); await enterText(textInput(), 'version = 1')
    expect(button('Replace current layout and import').disabled).toBe(true)
    await rest()
    expect(button('Replace current layout and import').disabled).toBe(false)
    for (const [format, blocked] of [['kle', true], ['toml', false]] as const) {
      // The format is a radio button now: choosing it is a click.
      await act(async () => host.querySelector<HTMLInputElement>(`dialog input[type="radio"][value="${format}"]`)!.click())
      expect(button('Replace current layout and import').disabled).toBe(blocked)
    }
  })
  it('chooses a file with a button, and shows its name until the text is changed by hand', async () => {
    await mount(); await click('Import')
    const choose = button('Choose file'), input = host.querySelector<HTMLInputElement>('dialog input[type="file"]')!
    const opened = vi.spyOn(input, 'click').mockImplementation(() => {})
    expect(input.hidden).toBe(true)
    expect(host.querySelector('.io-file')!.textContent).toBe('Choose file')
    expect(choose.hasAttribute('aria-describedby')).toBe(false)
    await click('Choose file')
    expect(opened).toHaveBeenCalledTimes(1)
    await fileChange({ name: 'mine.klp.toml', text: async () => 'version = 1' })
    expect(host.querySelector('.io-file')!.textContent).toBe('Choose filemine.klp.toml')
    expect(document.getElementById(choose.getAttribute('aria-describedby')!)!.textContent).toBe('mine.klp.toml')
    await enterText(textInput(), 'version = 1 ')
    expect(host.querySelector('.io-file')!.textContent).toBe('Choose file')
  })
  it('tells the state of the validation above the confirm button, and no error for a blank text', async () => {
    await mount(); await click('Import')
    const status = () => host.querySelector('dialog footer [role="status"]')!.textContent
    expect(status()).toBe('Choose a file or enter the text.')
    await enterText(textInput(), 'version = [')
    expect(status()).toBe('Validated automatically when you stop typing.')
    await rest()
    expect(status()).toBe('Errors prevent the import.')
    expect(host.querySelector('.document-dialog-body .io-issues')).not.toBeNull()
    await enterText(textInput(), ' \n ')
    await rest()
    expect(status()).toBe('Choose a file or enter the text.')
    expect(host.querySelector('.io-issues')).toBeNull()
    expect(textInput().hasAttribute('aria-invalid')).toBe(false)
    await enterText(textInput(), 'version = 1'); await rest()
    expect(status()).toBe('Ready to import · 0 warnings · 0 info')
    expect(diagnostics()).toContain('Document session: 1')
  })
  it('validates a development sample at once', async () => {
    await mount(); await click('Import')
    const select = host.querySelector<HTMLSelectElement>('dialog select')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(select, '0')
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(textInput().value).toBe(IO_SAMPLES[0].text)
    expect(button('Replace current layout and import').disabled).toBe(false)
  })
  it('goes to the errors only when asked', async () => {
    await mount(); await click('Import')
    const asked = () => [...host.querySelectorAll('dialog footer button')].some(item => item.textContent === 'View errors')
    const scrolled = vi.fn()
    Element.prototype.scrollIntoView = scrolled
    try {
      await enterText(textInput(), 'version = 1'); await rest()
      expect(asked()).toBe(false)
      textInput().focus()
      await enterText(textInput(), 'version = ['); expect(asked()).toBe(false); await rest()
      expect(asked()).toBe(true)
      expect(scrolled).not.toHaveBeenCalled()
      expect(document.activeElement).toBe(textInput())
      await click('View errors')
      const list = host.querySelector('.document-dialog-body .io-issues')
      expect(document.activeElement).toBe(list)
      expect(scrolled.mock.contexts).toEqual([list])
    } finally { delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView }
  })
  it('waits longer during an IME composition, and the usual time from its end', async () => {
    await mount(); await click('Import')
    const composition = async (type: string) => act(async () => { textInput().dispatchEvent(new CompositionEvent(type, { bubbles: true })) })
    await composition('compositionstart')
    await enterText(textInput(), 'version = 1'); await rest(); await rest()
    expect(button('Replace current layout and import').disabled).toBe(true)
    await act(async () => { vi.advanceTimersByTime(COMPOSING_VALIDATION_DELAY_MS - 2 * VALIDATION_DELAY_MS) })
    expect(button('Replace current layout and import').disabled).toBe(false)
    await enterText(textInput(), 'version = 1 ')
    await composition('compositionend')
    expect(button('Replace current layout and import').disabled).toBe(true)
    await rest()
    expect(button('Replace current layout and import').disabled).toBe(false)
  })
  it('armed Placement is cancelled on open and not rearmed on Cancel', async () => {
    await mount(); await click('Add object'); await click('Place 1.00u')
    expect(diagnostics()).toContain('Placement: armed')
    expect(button('File').disabled).toBe(false)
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
      await click('Add object')
      const preset = button('Place 1.00u')
      vi.spyOn(preset, 'focus').mockImplementation(() => undefined)
      Object.assign(preset, { setPointerCapture: vi.fn(), hasPointerCapture: () => false, releasePointerCapture: vi.fn() })
      await pointer(preset, 'pointerdown', operation === 'touch-pending' ? { pointerType: 'touch' } : {})
    } else await pointer(svg, 'pointerdown', operation === 'pan' ? { button: 1 } : { clientX: operation === 'move' ? 20 : 500 })
    expect(button('File').disabled).toBe(true)
    await act(async () => button('File').click())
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
    expect(document.activeElement).toBe(button('Close dialog'))
    expect(host.textContent).toContain('You cannot undo this operation')
    await click('Cancel')
    expect(history()).toContain('2 undo / 1 redo')
    await click('New'); await click('Replace current layout with an empty layout')
    expect(history()).toContain('0 undo / 0 redo')
    expect(diagnostics()).toContain('Document session: 2')
    expect(diagnostics()).toContain('Selection: none')
    expect(diagnostics()).toContain('Paste count: 0')
    expect(diagnostics()).toContain('Copied keys: Empty')
    expect(button('Add object').getAttribute('aria-expanded')).toBe('true')
    await click('New'); await click('Replace current layout with an empty layout')
    expect(diagnostics()).toContain('Document session: 3')
  })
  it('validation / Error / Cancel preserve both history branches, selection, clipboard, paste series and IDs', async () => {
    const layout = await mount()
    await click('Copy keys'); await click('Paste'); await click('Paste'); await click('Undo')
    const before = diagnostics(); const branches = history(); const source = structuredClone(layout)
    await importText(IO_SAMPLES[0].text)
    expect(button('Replace current layout and import').disabled).toBe(false)
    await enterText(textInput(), 'version = ['); await rest()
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
    expect(diagnostics()).toContain('Copied keys: Empty')
    await importText(text); await confirm()
    expect(diagnostics()).toContain('Document session: 3')
    await click('Add object')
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
    // X, Y, W and H sit in the detail card's overview.
    const field = host.querySelector<HTMLInputElement>('input[aria-label="Width (u)"]')!
    await act(async () => field.focus())
    await enterText(field, '9')
    await act(async () => {
      const target = button('File')
      target.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      target.focus()
      target.dispatchEvent(new Event('pointerup', { bubbles: true }))
      target.click()
    })
    await click(name === 'New' ? 'New' : name === 'Import' ? 'Import…' : 'Export…')
    expect(host.querySelector('dialog')?.open).toBe(true)
    await click(name === 'Export' ? 'Close export dialog' : 'Cancel')
    expect(history()).toContain('0 undo / 0 redo')
    expect(host.querySelector<HTMLInputElement>('input[aria-label="Width (u)"]')?.value).toBe('1')
  })
  it('keyboard navigation suppresses dirty blur, but ordinary dirty blur still commits', async () => {
    await mount()
    let field = host.querySelector<HTMLInputElement>('input[aria-label="Width (u)"]')!
    await act(async () => field.focus()); await enterText(field, '4')
    await act(async () => button('File').focus()); await click('Import'); await click('Cancel')
    expect(history()).toContain('0 undo / 0 redo')
    field = host.querySelector<HTMLInputElement>('input[aria-label="Width (u)"]')!
    await act(async () => field.focus()); await enterText(field, '2')
    await act(async () => host.querySelector<SVGSVGElement>('.editor-viewport-svg')!.focus())
    expect(history()).toContain('1 undo / 0 redo')
  })
  it('keeps a dirty Inspector draft unchanged when opening or closing Controls', async () => {
    await mount()
    const field = host.querySelector<HTMLInputElement>('input[aria-label="Width (u)"]')!
    await act(async () => field.focus()); await enterText(field, '4')
    await act(async () => {
      const target = button('Controls')
      target.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      target.focus()
      target.dispatchEvent(new Event('pointerup', { bubbles: true }))
      target.click()
    })
    expect(host.querySelector('.playground-controls-popover')?.hasAttribute('hidden')).toBe(false)
    expect(host.querySelector<HTMLInputElement>('input[aria-label="Width (u)"]')?.value).toBe('4')
    await click('Controls')
    expect(host.querySelector<HTMLInputElement>('input[aria-label="Width (u)"]')?.value).toBe('4')
    expect(history()).toContain('0 undo / 0 redo')
  })
  it('modal blocks Canvas shortcuts from textarea and button; composition Escape stays open, Tab cycles and focus returns', async () => {
    await mount(); await click('Duplicate keys')
    const before = history()
    await click('Import')
    for (const target of [textInput(), button('Choose file')]) {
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
    expect(document.activeElement).toBe(button('Close dialog'))
    await key(button('Close dialog'), 'Tab', { shiftKey: true })
    expect(document.activeElement).toBe(button('Cancel'))
    await key(button('Cancel'), 'Escape')
    await act(async () => frames.splice(0).forEach(callback => callback(0)))
    expect(document.activeElement).toBe(button('File'))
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
    expect(button('Add object').getAttribute('aria-expanded')).toBe('true')
    await click('Add object'); await click('Import'); await click('Cancel')
    expect(button('Add object').getAttribute('aria-expanded')).toBe('false')
  })
})
