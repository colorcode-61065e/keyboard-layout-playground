// @vitest-environment jsdom
import { act, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { KeyboardLayout } from '../../../core/model/layout'
import { EditorViewport } from '../viewport/EditorViewport'
import { matrix } from '../viewport/testSvg'
import { appI18n } from '../../../shared/i18n/i18n'
import { legendFontExternalRenderSpec, legendFontRenderSpec, resolveLegendFontPreset } from '../../../shared/legend-fonts/registry'
import { LAYOUT_TEMPLATES } from '../templates/layoutTemplates'
import { readFileSync } from 'node:fs'

let host: HTMLDivElement
let root: Root
let observers: Array<{ callback: ResizeObserverCallback; target?: Element }>
let frames: FrameRequestCallback[]

function fixture(loss = false) {
  const layout = createDefaultLayout({ name: '日本語 / layout' })
  layout.keys = [createDefaultKey({ id: 'key-1', position: { x: .125, y: 0 }, primary: { width: 1, height: 1 } })]
  if (loss) layout.groups = [{ id: 'group-1', name: 'Empty group', color: '#FFFFFF' }]
  return layout
}
function buttons(name: string) {
  return Array.from(host.querySelectorAll<HTMLButtonElement>('button')).filter(value => value.textContent === name || value.getAttribute('aria-label') === name)
}
function button(name: string) {
  const found = buttons(name)
  expect(found.length, name).toBe(1)
  return found[0]
}
async function click(name: string) {
  if (name === 'Export') await act(async () => button('Document menu').click())
  await act(async () => { button(name === 'Export' ? 'Export…' : name).click(); await Promise.resolve() })
}
async function changeFormat(format: 'toml' | 'kle' | 'svg' | 'png') {
  await act(async () => {
    const select = host.querySelector<HTMLSelectElement>('dialog select')!
    select.value = format
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
}
async function mount(layout: KeyboardLayout, fontId: 'neutral' | 'pixel' = 'neutral') {
  const preset = resolveLegendFontPreset(fontId)
  await act(async () => root.render(<StrictMode><EditorViewport layout={layout} showInspector showMoveStatus showLifecycleStatus
    legendFont={legendFontRenderSpec(preset)} exportLegendFont={legendFontExternalRenderSpec(preset)} exportFontPreset={preset}
    fontPreference={{ presetId: preset.id, onChange: vi.fn() }}
    initialSelection={{ selectedKeyIds: ['key-1'], activeKeyId: 'key-1' }} /></StrictMode>))
  await act(async () => {
    for (const observer of observers) if (observer.target) observer.callback([{ contentRect: { width: 800, height: 360 } } as ResizeObserverEntry], {} as ResizeObserver)
  })
}
function preview() { return host.querySelector<HTMLTextAreaElement>('dialog textarea[readonly]') }
function diagnostics() { return host.querySelector('[aria-label="Lifecycle diagnostics"]')!.textContent! }
function history() { return host.querySelector('[aria-label="Move status"]')!.textContent! }

beforeEach(async () => {
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  observers = []; frames = []
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('isSecureContext', true)
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frames.push(callback); return frames.length })
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: vi.fn(() => ({ matches: false })) })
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

describe('Production Export dialog', () => {
  it('keeps format information collapsed and localized with a 44px Info target', async () => {
    await mount(fixture()); await click('Export')
    const info = button('About output formats')
    const panel = host.querySelector<HTMLElement>('.export-format-info')!
    expect(info.getAttribute('aria-expanded')).toBe('false')
    expect(info.getAttribute('aria-controls')).toBe(panel.id)
    expect(info.getAttribute('aria-label')).toBe('About output formats')
    expect(info.querySelector('svg[aria-hidden="true"]')?.getAttribute('viewBox')).toBe('0 0 24 24')
    expect(panel.hidden).toBe(true)
    expect(host.querySelector('.export-format-field')?.nextElementSibling).toBe(panel)
    await click('About output formats')
    expect(panel.hidden).toBe(false)
    expect(info.getAttribute('aria-expanded')).toBe('true')
    expect([...panel.querySelectorAll('dt')].map(item => item.textContent)).toEqual(['KLP TOML', 'KLE JSON', 'SVG', 'PNG'])
    expect(panel.textContent).toContain('Comments and original formatting are not preserved.')
    expect(panel.textContent).toContain('Some information specific to indiviJewel Box cannot be preserved.')
    expect(panel.textContent).toContain('Vector image with editable text.')
    expect(panel.textContent).toContain('Pixel image.')
    await act(async () => appI18n.changeLanguage('ja'))
    expect(panel.textContent).toContain('コメントや元の書式は保持しません。')
    expect(panel.textContent).toContain('ピクセル画像。')
    expect(readFileSync('src/features/layout-editor/io/io.css', 'utf8')).toContain('width: 44px; min-width: 44px; height: 44px')
    await click('Export dialogを閉じる'); await click('ドキュメントメニュー'); await click('エクスポート…')
    expect(host.querySelector<HTMLElement>('.export-format-info')?.hidden).toBe(true)
  })

  it('prioritizes Filename and an enlarged exact read-only TOML output before collapsed details', async () => {
    await mount(fixture()); await click('Export')
    const dialog = host.querySelector('dialog')!
    const filename = dialog.querySelector<HTMLElement>('.io-export-filename')!
    const output = dialog.querySelector<HTMLElement>('.io-export-output')!
    const details = dialog.querySelector<HTMLDetailsElement>('.io-export-details')!
    expect(filename.compareDocumentPosition(output) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(output.compareDocumentPosition(details) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(dialog.querySelector('.io-summary, .io-export-state, .io-export-notice')).toBeNull()
    expect(dialog.querySelector('.export-format-info')?.hasAttribute('hidden')).toBe(true)
    expect(details.open).toBe(false)
    expect(preview()?.readOnly).toBe(true)
    expect(preview()?.rows).toBe(18)
    const css = readFileSync('src/features/layout-editor/io/io.css', 'utf8')
    expect(css).toContain('.io-export-output textarea { min-height: clamp(340px, 48vh, 600px); }')
    expect(css).toContain('.io-export-output textarea { min-height: min(360px, 42vh); }')
    expect(dialog.querySelector('.io-final-filename')?.textContent).toContain('日本語 - layout.klp.toml')
    expect(details.textContent).toContain('Exports the whole committed document.')
    expect(details.textContent).toContain('1 keys · 0 groups · 0 tags')
    expect(details.textContent).toContain('Layout name')
    expect(details.textContent).toContain('0 warnings · 0 info')
    expect(details.textContent).toContain('No issues.')
    expect(details.textContent).toContain('does not mark the document as saved')
  })
  it('localizes the selected Legend Font display name for both SVG and PNG summaries without changing its preset value', async () => {
    const layout = fixture()
    layout.keys[0].legend.text.center = 'A'
    await mount(layout, 'pixel')
    const familyBefore = host.querySelector<SVGTextElement>('text[font-family]')!.getAttribute('font-family')
    const historyBefore = history()
    expect(familyBefore).toContain('Legend BestTen CRT')
    await click('Export'); await changeFormat('svg')
    expect(host.textContent).toContain('Legend Font: Pixel (BestTen-CRT)')
    await changeFormat('png')
    expect(host.textContent).toContain('Legend Font: Pixel (BestTen-CRT)')
    expect(host.querySelector('.image-export-limit-warning')?.textContent).toContain('PNG')
    await act(async () => { await appI18n.changeLanguage('ja') })
    expect(host.textContent).toContain('印字（Legend）フォント: Pixel（ベストテンCRT）')
    expect(host.textContent).not.toContain('BestTen-CRT')
    expect(host.querySelector<SVGTextElement>('text[font-family]')!.getAttribute('font-family')).toBe(familyBefore)
    expect(history()).toBe(historyBefore)
  })

  it('copies and downloads the exact preview while preserving history and internal Clipboard', async () => {
    const writeText = vi.fn(async () => undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const blobs: Blob[] = []
    vi.spyOn(URL, 'createObjectURL').mockImplementation(blob => {
      if (!(blob instanceof Blob)) throw new Error('Expected Blob')
      blobs.push(blob); return 'blob:export'
    })
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    const source = fixture()
    await mount(source)
    await click('Copy keys'); await click('Duplicate keys'); await click('Undo')
    const beforeDocument = structuredClone(source)
    const beforeDiagnostics = diagnostics(); const beforeHistory = history()
    await click('Export')
    expect(document.activeElement).toBe(button('Close export dialog'))
    expect(preview()?.readOnly).toBe(true)
    const text = preview()!.value
    expect(text.startsWith('version = 1')).toBe(true)
    await click('Copy')
    expect(writeText).toHaveBeenCalledWith(text)
    expect(host.textContent).toContain('Copied to the OS clipboard')
    await click('Download')
    expect(blobs).toHaveLength(1)
    expect(await blobs[0].text()).toBe(text)
    expect(blobs[0].type).toBe('text/plain;charset=utf-8')
    expect(host.textContent).toContain('KLP TOML download started: 日本語 - layout.klp.toml')
    await click('Close export dialog')
    expect(source).toEqual(beforeDocument)
    expect(diagnostics()).toBe(beforeDiagnostics)
    expect(history()).toBe(beforeHistory)
    expect(host.textContent).toContain('Keys · 1 keys · 0 pastes')
  })

  it('blocks KLE app actions until this candidate is acknowledged and resets on reopen/format change', async () => {
    await mount(fixture(true)); await click('Export'); await changeFormat('kle')
    expect(host.querySelector('.io-loss-confirmation')?.textContent).toContain('Some information cannot be retained in KLE JSON (1).')
    expect(host.querySelector<HTMLDetailsElement>('.io-export-details')?.open).toBe(false)
    await click('Review information not retained')
    expect(host.querySelector<HTMLDetailsElement>('.io-export-details')?.open).toBe(true)
    expect(host.querySelector('.io-export-details')?.textContent).toContain('kle.export.groups_loss')
    expect(button('Copy').disabled).toBe(true)
    expect(button('Download').disabled).toBe(true)
    const checkbox = host.querySelector<HTMLInputElement>('dialog input[type="checkbox"]')!
    await act(async () => { checkbox.click() })
    expect(button('Copy').disabled).toBe(false)
    expect(button('Download').disabled).toBe(false)
    await changeFormat('toml')
    expect(host.querySelector('dialog input[type="checkbox"]')).toBeNull()
    await changeFormat('kle')
    expect(host.querySelector<HTMLInputElement>('dialog input[type="checkbox"]')!.checked).toBe(false)
    await click('Close export dialog'); await click('Export'); await changeFormat('kle')
    expect(host.querySelector<HTMLInputElement>('dialog input[type="checkbox"]')!.checked).toBe(false)
  })

  it('shows KLE boundary Error without text and independently regenerates TOML', async () => {
    const input = fixture(); input.keys[0].legend.text.center = 'A\nB'
    await mount(input); await click('Export'); await changeFormat('kle')
    expect(host.textContent).toContain('kle.export.legend_newline_unrepresentable')
    expect(host.querySelector('.io-export-blocked')?.textContent).toContain('Output blocked · 1 errors')
    expect(host.querySelector<HTMLDetailsElement>('.io-export-details')?.open).toBe(true)
    expect(preview()).toBeNull()
    expect(button('Copy').disabled).toBe(true)
    await click('Switch to KLP TOML')
    expect(preview()!.value).toContain('A\\nB')
    expect(button('Copy').disabled).toBe(false)
  })

  it('keeps Full-size ISO (JP) multiline KLE output blocked while TOML succeeds', async () => {
    const layout = LAYOUT_TEMPLATES.find(item => item.id === 'iso-jp-full')!.createLayout()
    await mount(layout); await click('Export')
    expect(preview()?.value).toContain('半角/\\n全角')
    expect(preview()?.value).toContain('カタカナ\\nひらがな')
    await changeFormat('kle')
    expect(host.querySelector('.io-export-blocked')?.textContent).toContain('Output blocked')
    expect(host.querySelector<HTMLDetailsElement>('.io-export-details')?.open).toBe(true)
    expect(host.querySelector('.io-export-details')?.textContent).toContain('kle.export.legend_newline_unrepresentable')
    expect(preview()).toBeNull()
    expect(button('Copy').disabled).toBe(true)
    expect(button('Download').disabled).toBe(true)
    await click('Switch to KLP TOML')
    expect(preview()?.value).toContain('半角/\\n全角')
  })

  it('keeps one OS write in flight across close/reopen and ignores its old completion notification', async () => {
    let resolve!: () => void
    const pending = new Promise<void>(done => { resolve = done })
    const writeText = vi.fn().mockReturnValueOnce(pending).mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    await mount(fixture()); await click('Export'); await click('Copy'); await click('Close export dialog'); await click('Export')
    await click('Copy')
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(host.textContent).toContain('Wait for the other copy operation to finish.')
    await act(async () => { resolve(); await pending })
    expect(host.textContent).not.toContain('Copied to the OS clipboard')
    await click('Copy')
    expect(writeText).toHaveBeenCalledTimes(2)
    expect(host.textContent).toContain('Copied to the OS clipboard')
  })

  it('keeps manual selection and Download available when Clipboard is insecure', async () => {
    vi.stubGlobal('isSecureContext', false)
    await mount(fixture()); await click('Export'); await click('Copy')
    expect(host.textContent).toContain('Direct clipboard writing is unavailable')
    expect(button('Download').disabled).toBe(false)
    await click('Select output text')
    expect(document.activeElement).toBe(preview())
    expect(host.textContent).toContain('Ctrl/Cmd+C')
    expect(host.textContent).not.toContain('Copied to the OS clipboard')
  })

  it('focuses the visible heading at narrow width and keeps text actions in one shared footer row', async () => {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: vi.fn(() => ({ matches: true })) })
    await mount(fixture()); await click('Export')
    const heading = host.querySelector<HTMLHeadingElement>('dialog h2')!
    expect(document.activeElement).toBe(heading)
    expect(heading.tabIndex).toBe(-1)
    const actionRow = host.querySelector('.export-dialog-actions')!
    expect(actionRow.querySelectorAll('button')).toHaveLength(4)
    expect(Array.from(actionRow.querySelectorAll('button')).map(item => item.getAttribute('aria-label') ?? item.textContent))
      .toEqual(['Select output text', 'Copy', 'Download', 'Close'])
  })
})
