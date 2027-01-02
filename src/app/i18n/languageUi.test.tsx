// @vitest-environment jsdom
import { act, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LanguageProvider } from '../../shared/i18n/LanguageProvider'
import { LanguageSelect } from '../../shared/i18n/LanguageSelect'
import { DisplayPreferenceEditor } from '../DisplayPreferenceEditor'
import { createSettingsShowcaseLayout } from '../../features/layout-editor/settings/showcaseFixtures'
import { matrix } from '../../features/layout-editor/viewport/testSvg'
import { VALIDATION_DELAY_MS } from '../../features/layout-editor/io/importSession'
import { appI18n } from '../../shared/i18n/i18n'
import { LANGUAGE_STORAGE_KEY } from '../../shared/i18n/languagePreference'
import { LEGEND_FONT_STORAGE_KEY } from '../displayPreference'

let host: HTMLDivElement
let root: Root
let observers: Array<{ callback: ResizeObserverCallback; target?: Element }>
let writes: Array<[string, string]>

function button(name: string) {
  const found = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).filter(value => value.textContent === name || value.getAttribute('aria-label') === name)
  expect(found.length, name).toBe(1)
  return found[0]
}
/** A detail section's heading, by its name. */
function section(name: string) {
  const found = [...host.querySelectorAll<HTMLButtonElement>('.inspector-accordion-heading button')].find(item => item.querySelector('strong')?.textContent === name)
  expect(found, name).toBeDefined()
  return found!
}
/** Presses a section heading as a pointer does: focus moves to it, then it is clicked. */
async function pressSection(name: string) {
  const heading = section(name)
  await act(async () => { heading.focus(); heading.click() })
}
async function click(name: string) {
  const action = { New: 'New', Import: 'Import…', '新規': '新規作成', 'インポート': '読み込み…' }[name]
  if (action) await act(async () => button(name === '新規' || name === 'インポート' ? 'ファイル' : 'File').click())
  await act(async () => button(action ?? name).click())
}
async function input(element: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function textareaInput(element: HTMLTextAreaElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function changeLanguage(locale: 'ja' | 'en') {
  const select = host.querySelector<HTMLSelectElement>('.app-language-select select')!
  await act(async () => {
    select.value = locale
    select.dispatchEvent(new Event('change', { bubbles: true }))
    await Promise.resolve()
  })
}
async function pointer(target: Element, type: string, extras: Record<string, unknown> = {}) {
  await act(async () => {
    const event = new Event(type, { bubbles: true, cancelable: true })
    Object.assign(event, { pointerId: 7, pointerType: 'mouse', button: 0, clientX: 20, clientY: 20, isPrimary: true, ...extras })
    target.dispatchEvent(event)
  })
}
function diagnostics() {
  const region = host.querySelector('[aria-label="Lifecycle diagnostics"]')!
  return Array.from(region.children).slice(1).map(item => item.textContent).join('')
}
function history() { return host.querySelector('[aria-label="Move status"]')!.textContent! }

async function mount() {
  const layout = createSettingsShowcaseLayout()
  await act(async () => root.render(<StrictMode><LanguageProvider><LanguageSelect />
    <DisplayPreferenceEditor layout={layout} initialInspectorTab="settings" showLifecycleStatus
      initialSelection={{ selectedKeyIds: [layout.keys[0].id], activeKeyId: layout.keys[0].id }} />
  </LanguageProvider></StrictMode>))
  await act(async () => {
    for (const observer of observers) if (observer.target) observer.callback([{ contentRect: { width: 800, height: 360 } } as ResizeObserverEntry], {} as ResizeObserver)
  })
  return layout
}

beforeEach(async () => {
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  observers = []; writes = []
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  Object.defineProperty(window, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => key === LANGUAGE_STORAGE_KEY ? 'en' : null,
    setItem: (key: string, value: string) => { writes.push([key, value]) },
  } })
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { callback(0); return 1 })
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
  await act(async () => { await appI18n.changeLanguage('en') })
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('production language selector and editor state boundary', () => {
  it('switches only the gothic display name while preserving the preset, rendered family, preference, and history', async () => {
    Object.defineProperty(window.localStorage, 'getItem', { configurable: true,
      value: (key: string) => key === LANGUAGE_STORAGE_KEY ? 'en' : key === LEGEND_FONT_STORAGE_KEY ? 'gothic' : null })
    await mount()
    const historyBefore = history()
    const diagnosticsBefore = diagnostics()
    const fontFamiliesBefore = Array.from(host.querySelectorAll<SVGTextElement>('text[font-family]'))
      .map(element => element.getAttribute('font-family'))
    expect(fontFamiliesBefore.some(value => value?.includes('Legend Kurobara Cinderella'))).toBe(true)
    await pressSection('Legend Font')
    expect(host.querySelector<HTMLInputElement>('input[value="gothic"]')!.checked).toBe(true)
    expect(host.textContent).toContain('Kurobara Cinderella')
    expect(host.textContent).not.toContain('黒薔薇シンデレラ')

    await changeLanguage('ja')
    expect(host.querySelector<HTMLInputElement>('input[value="gothic"]')!.checked).toBe(true)
    expect(host.textContent).toContain('黒薔薇シンデレラ')
    expect(host.textContent).not.toContain('Kurobara Cinderella')
    expect(Array.from(host.querySelectorAll<SVGTextElement>('text[font-family]'))
      .map(element => element.getAttribute('font-family'))).toEqual(fontFamiliesBefore)
    expect(history()).toBe(historyBefore)
    expect(diagnostics()).toBe(diagnosticsBefore)
    expect(writes.some(([key]) => key === LEGEND_FONT_STORAGE_KEY)).toBe(false)
  })

  it('preserves an unfinished layout background color draft while translating its label', async () => {
    const source = await mount()
    const formalBefore = structuredClone(source)
    await pressSection('Display')
    const english = host.querySelector<HTMLInputElement>('[aria-label="Layout background color"]')!
    await input(english, '#12')
    const language = host.querySelector<HTMLSelectElement>('.app-language-select select')!
    await act(async () => language.focus())
    await changeLanguage('ja')
    expect(host.querySelector<HTMLInputElement>('[aria-label="レイアウト背景色"]')!.value).toBe('#12')
    expect(source).toEqual(formalBefore)
  })

  it('preserves dirty and invalid Settings drafts, history, clipboard, selection and viewport through repeated switches', async () => {
    const source = await mount()
    const formalBefore = structuredClone(source)
    await click('Copy keys'); await click('Paste'); await click('Undo'); await click('Zoom in')
    await pressSection('Grid & Units')
    const field = host.querySelector<HTMLInputElement>('[aria-label="Grid spacing X (u)"]')!
    await input(field, '0.4')
    const before = { diagnostics: diagnostics(), history: history(), viewBox: host.querySelector('.editor-viewport-svg')!.getAttribute('viewBox') }
    const select = host.querySelector<HTMLSelectElement>('.app-language-select select')!
    await act(async () => select.focus())
    await changeLanguage('ja')
    expect(document.documentElement.lang).toBe('ja')
    expect(select.value).toBe('ja')
    expect(field.value).toBe('0.4')
    expect(host.textContent).toContain('グリッドと単位')
    expect(diagnostics()).toBe(before.diagnostics)
    expect(host.querySelector('.lifecycle-diagnostics output')!.textContent).toContain('コピーしたキー')
    expect(button('貼り付け').disabled).toBe(false)
    expect(history()).toBe(before.history)
    expect(host.querySelector('.editor-viewport-svg')!.getAttribute('viewBox')).toBe(before.viewBox)
    expect(source).toEqual(formalBefore)

    await act(async () => field.focus())
    await input(field, 'not-a-number')
    await act(async () => field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })))
    expect(field.value).toBe('not-a-number')
    expect(host.textContent).toContain('有限の数値')
    await act(async () => select.focus())
    await changeLanguage('en')
    expect(field.value).toBe('not-a-number')
    expect(host.textContent).toContain('Enter a finite number.')
    await changeLanguage('ja')
    expect(field.value).toBe('not-a-number')
    expect(writes).toEqual(expect.arrayContaining([[LANGUAGE_STORAGE_KEY, 'ja'], [LANGUAGE_STORAGE_KEY, 'en']]))
  })

  it('persists same-language explicit selection and keeps the page choice when storage writing fails', async () => {
    await mount()
    await changeLanguage('en')
    expect(writes.at(-1)).toEqual([LANGUAGE_STORAGE_KEY, 'en'])
    Object.defineProperty(window.localStorage, 'setItem', { configurable: true, value: () => { throw Error('QuotaExceededError') } })
    await changeLanguage('ja')
    expect(host.querySelector<HTMLSelectElement>('.app-language-select select')!.value).toBe('ja')
    expect(document.documentElement.lang).toBe('ja')
  })

  it('keeps the App language through New and Import document-session replacements', async () => {
    await mount()
    await changeLanguage('ja')
    await click('新規')
    await click('現在のレイアウトを空のレイアウトへ置き換える')
    expect(host.querySelector<HTMLSelectElement>('.app-language-select select')!.value).toBe('ja')
    expect(document.documentElement.lang).toBe('ja')

    await click('インポート')
    await textareaInput(host.querySelector<HTMLTextAreaElement>('dialog textarea')!, 'version = 1\n[metadata]\nname = "Manual"')
    // The text is validated once the typing has rested.
    await act(async () => { await new Promise(resolve => setTimeout(resolve, VALIDATION_DELAY_MS + 20)) })
    await click('現在のレイアウトを置き換えて読み込む')
    expect(host.querySelector<HTMLSelectElement>('.app-language-select select')!.value).toBe('ja')
    expect(document.documentElement.lang).toBe('ja')
  })

  it('limits blur suppression to the language intent and leaves later commit and discard behavior intact', async () => {
    await mount()
    await pressSection('Grid & Units')
    const findGridX = () => host.querySelector<HTMLInputElement>('[aria-label="Grid spacing X (u)"]')!
    await input(findGridX(), '0.4')
    const language = host.querySelector<HTMLSelectElement>('.app-language-select select')!
    await act(async () => language.focus())
    expect(findGridX().value).toBe('0.4')
    await changeLanguage('en')
    expect(findGridX().value).toBe('0.4')

    await act(async () => findGridX().focus())
    await input(findGridX(), '0.5')
    await act(async () => findGridX().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })))
    expect(findGridX().value).toBe('0.5')

    await act(async () => findGridX().focus())
    await input(findGridX(), '0.6')
    await act(async () => findGridX().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })))
    expect(findGridX().value).toBe('0.5')

    await act(async () => findGridX().focus())
    await input(findGridX(), '0.7')
    await act(async () => host.querySelector<HTMLInputElement>('[aria-label="Grid spacing Y (u)"]')!.focus())
    expect(findGridX().value).toBe('0.7')

    await act(async () => findGridX().focus())
    await input(findGridX(), '0.8')
    // Closing the section from its heading commits the half-typed value, as any blur does.
    await pressSection('Grid & Units')
    expect(host.querySelector('[aria-label="Grid spacing X (u)"]')).toBeNull()
    await pressSection('Grid & Units')
    expect(findGridX().value).toBe('0.8')
  })

  it('rejects IME, Palette pointer, and Modal-time changes without delayed application', async () => {
    await mount()
    const language = host.querySelector<HTMLSelectElement>('.app-language-select select')!
    const settingsButton = section('Grid & Units')
    await act(async () => settingsButton.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true })))
    expect(language.disabled).toBe(true)
    await changeLanguage('ja')
    expect(language.value).toBe('en')
    await act(async () => settingsButton.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true })))
    expect(language.value).toBe('en')

    await click('Add object')
    const preset = button('Place 1.00u')
    vi.spyOn(preset, 'focus').mockImplementation(() => undefined)
    Object.assign(preset, { setPointerCapture: vi.fn(), hasPointerCapture: () => false, releasePointerCapture: vi.fn() })
    await pointer(preset, 'pointerdown')
    expect(language.disabled).toBe(true)
    await changeLanguage('ja')
    expect(language.value).toBe('en')
    await pointer(preset, 'pointercancel')
    expect(language.value).toBe('en')

    await click('New')
    expect(language.disabled).toBe(true)
    await changeLanguage('ja')
    expect(language.value).toBe('en')
    await act(async () => Array.from(host.querySelectorAll<HTMLButtonElement>('dialog button')).find(value => value.textContent === 'Cancel')!.click())
    expect(language.value).toBe('en')
    await changeLanguage('ja')
    expect(language.value).toBe('ja')
  })

  it('allows switching while Palette placement is armed without cancelling it', async () => {
    await mount()
    await click('Add object')
    await click('Place 1.00u')
    expect(diagnostics()).toContain('Placement: armed')
    const language = host.querySelector<HTMLSelectElement>('.app-language-select select')!
    expect(language.disabled).toBe(false)
    await changeLanguage('ja')
    expect(language.value).toBe('ja')
    expect(diagnostics()).toContain('Placement: armed')
  })

  it.each(['move', 'marquee', 'pan', 'rotate', 'resize'] as const)('rejects %s pointer-time changes at both UI and apply boundaries', async operation => {
    await mount()
    const language = host.querySelector<HTMLSelectElement>('.app-language-select select')!
    const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
    vi.spyOn(svg, 'focus').mockImplementation(() => undefined)
    Object.assign(document, { elementFromPoint: () => svg })
    let target: Element = svg
    let extras: Record<string, unknown> = {}
    if (operation === 'move') extras = { clientX: 20, clientY: 20 }
    if (operation === 'marquee') extras = { clientX: 700, clientY: 300 }
    if (operation === 'pan') extras = { button: 1 }
    if (operation === 'rotate') { await click('Rotate'); target = host.querySelector('[data-control-rotation-handle]')! }
    if (operation === 'resize') target = host.querySelector('[data-control-resize-handle]')!
    await pointer(target, 'pointerdown', extras)
    expect(language.disabled).toBe(true)
    await changeLanguage('ja')
    expect(language.value).toBe('en')
    expect(writes).not.toContainEqual([LANGUAGE_STORAGE_KEY, 'ja'])
  })
})
