// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { act, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { appI18n } from '../../../shared/i18n/i18n'
import { legendFontExternalRenderSpec, resolveLegendFontPreset } from '../../../shared/legend-fonts/registry'
import { ExportDialog } from './ExportDialog'
import { NARROW_DIALOG } from './narrowDialog'

const pdf = vi.hoisted(() => ({ preparePrintArtwork: vi.fn(() => new Promise(() => {})) }))
vi.mock('./printPdf', () => pdf)
const images = vi.hoisted(() => ({ generateSvgImage: vi.fn(() => new Promise(() => {})) }))
vi.mock('./svgImageExport', () => images)

let host: HTMLDivElement
let root: Root
let narrow: boolean
let listeners: Set<() => void>
const close = vi.fn(), back = vi.fn()
const write = vi.fn()
const layout = createDefaultLayout({ name: '自作' })
layout.keys = [createDefaultKey({ id: 'a', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })]
const preset = resolveLegendFontPreset('neutral')
const SESSION = {}

async function show(current = layout, fromMenu = true) {
  const snapshot = { layout: current, revision: 1 }
  await act(async () => root.render(<StrictMode><ExportDialog session={SESSION} initialSnapshot={snapshot} revision={1} getSnapshot={() => snapshot}
    isCurrent={() => true} clipboardWriter={{ isPending: () => false, write }} close={close} back={fromMenu ? back : undefined}
    exportLegendFont={legendFontExternalRenderSpec(preset)} exportFontPreset={preset} /></StrictMode>))
}
const $ = <T extends HTMLElement>(selector: string) => host.querySelector<T>(selector)
const dialog = () => $<HTMLDialogElement>('dialog')!
const title = () => $('h2')!
// jsdom has only the attribute.
const inert = (element: HTMLElement) => element.hasAttribute('inert')
const list = () => $('.export-list')!
const detail = () => $('.export-detail')!
const format = (value: string) => $<HTMLButtonElement>(`.export-list button[value="${value}"]`)!
const click = (element: HTMLElement) => act(async () => element.click())
const actions = () => Array.from(host.querySelectorAll('footer button')).map(item => item.getAttribute('aria-label') ?? item.textContent)
const send = async (type: string) => {
  const event = new Event(type, { cancelable: true })
  await act(async () => { dialog().dispatchEvent(event) })
  return event
}
const press = (key: string, shiftKey = false) => act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true })) })
const setNarrow = (value: boolean) => act(async () => { narrow = value; listeners.forEach(notify => notify()) })
const type = (input: HTMLInputElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
})

beforeEach(async () => {
  narrow = true; listeners = new Set()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: (media: string) => ({ get matches() { return narrow && media === NARROW_DIALOG },
    addEventListener: (_: string, notify: () => void) => listeners.add(notify), removeEventListener: (_: string, notify: () => void) => listeners.delete(notify) }) })
  Object.assign(HTMLDialogElement.prototype, { showModal(this: HTMLDialogElement) { this.open = true } })
  for (const mock of [close, back, write, pdf.preparePrintArtwork, images.generateSvgImage]) mock.mockClear()
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  await act(async () => { await appI18n.changeLanguage('ja') })
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals() })

describe('The two steps of a narrow export dialog', () => {
  it('uses the same condition as the styles', () => {
    expect(readFileSync('src/features/layout-editor/io/io.css', 'utf8')).toContain(`@media ${NARROW_DIALOG} {`)
  })
  it('begins with the list alone: plain buttons, none chosen, and no footer', async () => {
    await show()
    expect(title().textContent).toBe('レイアウトを書き出す')
    expect(document.activeElement).toBe(title())
    expect([title().getAttribute('aria-label'), title().querySelectorAll('wbr').length]).toEqual(['レイアウトを書き出す', 1])
    expect(Array.from(list().querySelectorAll('.export-format-button .choice-name')).map(item => item.textContent))
      .toEqual(['KLP TOML', 'KLE JSON', 'SVG画像', 'PNG画像', 'PDF（原寸印刷）'])
    expect(host.querySelector('input[type="radio"]')).toBeNull()
    expect(list().querySelector('.export-format-info-trigger')).not.toBeNull()
    expect([inert(list()), inert(detail()), $('footer')]).toEqual([false, true, null])
    await click($('.back-button')!)
    expect(back).toHaveBeenCalledTimes(1)
  })
  it('opens a format, TOML too, and Back leads to its button in the list', async () => {
    await show()
    for (const [value, name] of [['toml', 'KLP TOML'], ['pdf', 'PDF（原寸印刷）']]) {
      detail().scrollTop = 50
      await click(format(value))
      expect(title().textContent).toBe(name)
      expect(document.activeElement).toBe(title())
      expect([inert(list()), inert(detail()), detail().scrollTop]).toEqual([true, false, 0])
      expect($('.back-button')!.getAttribute('aria-label')).toBe('出力形式に戻る')
      await click($('.back-button')!)
      expect([inert(list()), inert(detail())]).toEqual([false, true])
      expect(document.activeElement).toBe(format(value))
    }
    expect([back, close].map(mock => mock.mock.calls.length)).toEqual([0, 0])
  })
  it('follows the back gesture one step at a time', async () => {
    await show(); await click(format('kle'))
    expect((await send('cancel')).defaultPrevented).toBe(true)
    expect([inert(list()), back.mock.calls.length]).toEqual([false, 0])
    // Closed by the browser without asking first: the list still shows.
    await click(format('kle')); dialog().open = false; await send('close')
    expect([dialog().open, inert(list()), back.mock.calls.length]).toEqual([true, false, 0])
    await send('cancel')
    expect([back.mock.calls.length, close.mock.calls.length]).toEqual([1, 0])
  })
  it('closes from either step with Close and Escape', async () => {
    await show(); await click($('.dialog-close')!); await click(format('toml'))
    await click($('.dialog-close')!); await press('Escape')
    expect([close.mock.calls.length, back.mock.calls.length]).toEqual([3, 0])
  })
  it('has Back in the second step only, where the dialog was not opened from the menu', async () => {
    await show(layout, false)
    expect($('.back-button')).toBeNull()
    await click(format('svg'))
    await click($('.back-button')!)
    expect([$('.back-button'), inert(list())]).toEqual([null, false])
  })
  it('keeps the file name and the settings while the list shows', async () => {
    await show(); await click(format('toml'))
    await type($<HTMLInputElement>('.io-export-filename input')!, 'mine')
    await click($('.back-button')!); await click(format('svg'))
    await type($<HTMLInputElement>('.image-export-settings input[type="text"]')!, '3')
    await click($('.back-button')!); await click(format('svg'))
    expect($<HTMLInputElement>('.image-export-settings input[type="text"]')!.value).toBe('3')
    expect(images.generateSvgImage).toHaveBeenCalledTimes(1)
    await click($('.back-button')!); await click(format('toml'))
    expect($<HTMLInputElement>('.io-export-filename input')!.value).toBe('mine')
  })
  it('has the actions of the format in the footer, without a second Close', async () => {
    write.mockReturnValue(new Promise(() => {}))
    await show(); await click(format('toml'))
    expect(actions()).toEqual(['出力テキストを全選択', 'コピー', 'ダウンロード'])
    await click(Array.from(host.querySelectorAll<HTMLButtonElement>('footer button'))[1])
    expect(actions()[1]).toBe('コピー中…')
    await click($('.back-button')!); await click(format('png'))
    expect(actions()).toEqual(['ダウンロード'])
  })
  it('keeps Tab inside the step in sight', async () => {
    await show()
    format('pdf').focus(); await press('Tab')
    expect(document.activeElement).toBe($('.back-button'))
    await press('Tab', true)
    expect(document.activeElement).toBe(format('pdf'))
    // Every action of the footer is disabled while the image is made: the last stop is what the browser reaches last.
    await click(format('svg'))
    $('.back-button')!.focus(); await press('Tab', true)
    expect(document.activeElement).toBe(Array.from(detail().querySelectorAll('summary')).at(-1))
  })
  it('says in the footer that KLE JSON waits for the confirmation, and leads to it', async () => {
    const scrolled = vi.fn()
    Object.assign(Element.prototype, { scrollIntoView: scrolled })
    const lossy = { ...structuredClone(layout), groups: [{ id: 'g', name: 'Empty', color: '#FFFFFF' }] }
    await show(lossy); await click(format('toml'))
    expect($('.io-footer-state')).toBeNull()
    await click($('.back-button')!); await click(format('kle'))
    const checkbox = $<HTMLInputElement>('.io-loss-confirmation input')!
    const actionsDisabled = () => Array.from(host.querySelectorAll<HTMLButtonElement>('.export-dialog-actions button')).slice(1).map(item => item.disabled)
    expect($('.io-footer-status')!.textContent).toBe('残らない情報の確認が必要です。')
    expect([document.activeElement, scrolled.mock.calls.length, actionsDisabled()]).toEqual([title(), 0, [true, true]])
    await click($('.export-dialog-actions button')!)
    expect($('.io-notification')!.textContent).toBe('出力を選びました。')
    expect($('.io-footer-link')!.textContent).toBe('確認する')
    await click($('.io-footer-link')!)
    expect(document.activeElement).toBe(checkbox)
    expect(scrolled.mock.instances[0]).toBe($('.io-loss-confirmation'))
    await click(checkbox)
    expect([$('.io-footer-state'), actionsDisabled()]).toEqual([null, [false, false]])
    expect($('.io-notification')!.textContent).toBe('出力を選びました。「コピー」でもコピーできます。')
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
  })
  it('leads from the footer to the errors of a blocked KLE JSON', async () => {
    Object.assign(Element.prototype, { scrollIntoView: vi.fn() })
    const blocked = structuredClone(layout)
    blocked.keys.push(structuredClone(layout.keys[0]))
    await show(blocked); await click(format('kle'))
    expect($('.io-footer-status')!.textContent).toBe('エラーで出力できません。')
    $<HTMLDetailsElement>('.io-export-details')!.open = false
    await click($('.io-footer-link')!)
    expect($<HTMLDetailsElement>('.io-export-details')!.open).toBe(true)
    expect(document.activeElement).toBe($('.io-issues'))
    await setNarrow(false)
    expect($('.io-footer-state')).toBeNull()
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
  })
  it('switches a blocked KLE JSON to TOML without going back to the list', async () => {
    const blocked = structuredClone(layout)
    blocked.keys.push({ ...structuredClone(layout.keys[0]), id: 'a' })
    await show(blocked); await click(format('kle'))
    await click(Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(item => item.textContent === 'KLP TOMLへ切り替え')!)
    expect([title().textContent, inert(list())]).toEqual(['KLP TOML', true])
    expect(document.activeElement).toBe(title())
  })
  it('does nothing for the PDF until PDF is chosen', async () => {
    await show(); await click(format('toml'))
    expect(pdf.preparePrintArtwork).not.toHaveBeenCalled()
    await click($('.back-button')!); await click(format('pdf'))
    await vi.waitFor(() => expect(pdf.preparePrintArtwork).toHaveBeenCalled())
  })
  it('keeps the format and the settings when the width changes', async () => {
    narrow = false
    await show()
    expect(title().textContent).toBe('レイアウトを書き出す')
    expect(actions().at(-1)).toBe('閉じる')
    await click($<HTMLInputElement>('input[type="radio"][value="svg"]')!)
    const padding = $<HTMLInputElement>('.image-export-settings input[type="text"]')!
    await type(padding, '3'); padding.focus()
    await setNarrow(true)
    expect([title().textContent, inert(list()), inert(detail())]).toEqual(['SVG画像', true, false])
    expect([document.activeElement, padding.value]).toEqual([padding, '3'])
    await setNarrow(false)
    expect($('[inert]')).toBeNull()
    expect($<HTMLInputElement>('input[type="radio"][value="svg"]')!.checked).toBe(true)
    expect(document.activeElement).toBe(padding)
  })
})
