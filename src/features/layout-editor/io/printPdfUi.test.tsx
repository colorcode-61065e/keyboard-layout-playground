// @vitest-environment jsdom
import { act, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { layoutPrintPages } from '../../../core/print/pageLayout'
import { appI18n } from '../../../shared/i18n/i18n'
import { legendFontExternalRenderSpec, resolveLegendFontPreset } from '../../../shared/legend-fonts/registry'
import { ExportDialog } from './ExportDialog'
import type { CreatePrintPdfOptions } from './printPdf'
import { ImageExportFailure } from './svgImageExport'

const pdf = vi.hoisted(() => ({ preparePrintArtwork: vi.fn(), layoutPrintArtwork: vi.fn(), createPrintPdf: vi.fn() }))
vi.mock('./printPdf', () => pdf)
const images = vi.hoisted(() => ({ generatePngImage: vi.fn() }))
vi.mock('./pngImageExport', () => images)

let host: HTMLDivElement
let root: Root
let makes: { options: CreatePrintPdfOptions; finish: () => void; fail: (error: Error) => void }[]
let width: number
let downloads: string[]
const close = vi.fn()

const layout = createDefaultLayout({ name: '自作' })
layout.keys = [createDefaultKey({ id: 'a', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })]
const preset = resolveLegendFontPreset('neutral')
const SESSION = {}
const initialSnapshot = { layout, revision: 1 }
async function show(revision = 1, shown = layout) {
  await act(async () => root.render(<StrictMode><ExportDialog session={SESSION} initialSnapshot={initialSnapshot} revision={revision}
    getSnapshot={() => ({ layout: shown, revision })} isCurrent={() => true} clipboardWriter={{ isPending: () => false, write: vi.fn() }} close={close}
    exportLegendFont={legendFontExternalRenderSpec(preset)} exportFontPreset={preset} /></StrictMode>))
}
const radio = (value: string) => host.querySelector<HTMLInputElement>(`input[type="radio"][value="${value}"]`)
const choose = async (value: string) => act(async () => (radio(value) ?? host.querySelector<HTMLButtonElement>(`.export-list button[value="${value}"]`))!.click())
const checkbox = (name: string) => Array.from(host.querySelectorAll('label')).find(label => label.textContent!.trim() === name)?.querySelector('input')
const button = (name: string) => Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(item => item.textContent === name)
const text = () => host.querySelector('dialog')!.textContent!
const status = () => host.querySelector('p[role="status"]')!.textContent
const finish = async () => act(async () => makes.at(-1)!.finish())

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:art'), revokeObjectURL: vi.fn() }))
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) })
  Object.assign(HTMLDialogElement.prototype, { showModal: function(this: HTMLDialogElement) { this.open = true } })
  downloads = []
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function(this: HTMLAnchorElement) { downloads.push(this.download) })
  makes = []
  width = 100
  pdf.preparePrintArtwork.mockReset().mockImplementation(async () => ({ svg: new Blob(['svg']), bounds: { minX: 0, minY: 0, maxX: width, maxY: 50 },
    content: { minX: 0, minY: 0, maxX: width, maxY: 50 }, layoutName: '', issues: [] }))
  pdf.layoutPrintArtwork.mockReset().mockImplementation((artwork, page) => layoutPrintPages({ ...page, artwork: artwork.content, drawn: artwork.drawn }))
  pdf.createPrintPdf.mockReset().mockImplementation((_artwork, _layout, options) => new Promise((resolve, reject) => {
    options.signal.addEventListener('abort', () => reject(new DOMException('', 'AbortError')))
    makes.push({ options, finish: () => resolve(new Blob(['pdf'])), fail: reject })
  }))
  images.generatePngImage.mockReset().mockReturnValue(new Promise(() => {}))
  close.mockReset()
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  await act(async () => { await appI18n.changeLanguage('ja') })
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('PNG settings in the export dialog', () => {
  it('offers 72, 150 and 300 dpi, read out with their unit, and makes the PNG at the chosen one', async () => {
    await show(); await choose('png')
    const group = radio('150')!.closest('fieldset')!
    expect(group.querySelector('legend')!.textContent).toBe('解像度（dpi）')
    const options = Array.from(group.querySelectorAll('input'))
    expect(options.map(input => [input.value, input.checked, input.getAttribute('aria-label')])).toEqual([
      ['72', false, '72 dpi'], ['150', true, '150 dpi'], ['300', false, '300 dpi']])
    expect(Array.from(group.querySelectorAll('.choice')).map(choice => choice.textContent)).toEqual(['72', '150', '300'])
    expect(images.generatePngImage.mock.lastCall![3]).toBe(150)
    await choose('300')
    await act(async () => button('PNGプレビューを再生成')!.click())
    expect(images.generatePngImage.mock.lastCall![3]).toBe(300)
  })
})

describe('checkboxes of the image settings', () => {
  it('stand together in one list, a note right after its own row', async () => {
    const untitled = createDefaultLayout({ name: '' })
    untitled.keys = layout.keys
    await show(1, untitled)
    const rows = () => Array.from(host.querySelector('.image-export-checkboxes')!.children).map(row => row.textContent!.trim())
    await choose('svg')
    expect(rows()).toEqual(['グループを表示', '印字を表示', 'マイコンボードを表示', 'ケースを描く', 'タイトルを表示', '作者名を表示'])
    await act(async () => checkbox('タイトルを表示')!.click())
    expect(rows()).toEqual(['グループを表示', '印字を表示', 'マイコンボードを表示', 'ケースを描く', 'タイトルを表示', 'レイアウト名が空のため、タイトル領域は追加されません。', '作者名を表示'])
    await choose('pdf')
    expect(rows()).toHaveLength(3)
  })
})

describe('PDF in the export dialog', () => {
  it('is the last format, and does nothing until it is chosen', async () => {
    await show()
    const formats = Array.from(host.querySelectorAll<HTMLInputElement>('.export-format-field input')).map(input => input.value)
    expect(formats).toEqual(['toml', 'kle', 'svg', 'png', 'pdf'])
    expect(host.querySelector('.export-format-field')!.textContent).toContain('PDF（原寸印刷）実寸で紙に印刷')
    expect(host.querySelector('.export-format-info')!.textContent).toContain('1u = 19.05mm の実寸で印刷するためのファイルです。')
    expect(pdf.preparePrintArtwork).not.toHaveBeenCalled()
  })

  it('shows the settings of a print with their defaults, and none of the image-only ones', async () => {
    await show(); await choose('pdf')
    expect(['a4', 'auto'].map(value => radio(value)!.checked)).toEqual([true, true])
    expect(Array.from(host.querySelectorAll('.image-export-settings input')).map(input => (input as HTMLInputElement).value))
      .toEqual(['a4', 'a3', 'letter', 'auto', 'portrait', 'landscape', 'on', 'on', 'on'])
    expect(checkbox('背景を白にする')!.checked).toBe(true)
    for (const name of ['余白', '解像度', 'タイトルを表示', '作者名を表示']) expect(text()).not.toContain(name)
  })

  it('makes the PDF by itself, tells begin and end, and downloads it as .pdf', async () => {
    await show(); await choose('pdf')
    expect(status()).toBe('PDFを作成しています…')
    expect(button('ダウンロード')!.disabled).toBe(true)
    width = 500
    await choose('a3')
    await act(async () => makes.at(-1)!.options.onProgress!(1, 2))
    expect(host.querySelector('.print-progress')!.textContent).toBe('PDFを作成しています…（1/2 ページ）')
    expect(status()).toBe('PDFを作成しています…')
    await finish()
    expect(status()).toBe('PDFを作成しました')
    expect(text()).toContain('自作.pdf')
    await act(async () => button('ダウンロード')!.click())
    expect(downloads).toEqual(['自作.pdf'])
  })

  it('never offers a PDF of earlier settings or of an earlier layout', async () => {
    await show(); await choose('pdf'); await finish()
    const download = () => button('ダウンロード')!.disabled
    expect(download()).toBe(false)
    await choose('letter')
    expect(download()).toBe(true)
    await finish()
    expect(download()).toBe(false)
    await act(async () => checkbox('背景を白にする')!.click())
    expect(download()).toBe(true)
    await finish()
    expect(download()).toBe(false)
    await show(2)
    expect(download()).toBe(true)
    await finish()
    expect(download()).toBe(false)
  })

  it('describes the pages and draws a map of them', async () => {
    width = 500
    await show(); await choose('pdf')
    expect(host.querySelector('.print-pages-summary')!.textContent).toBe('A4 横 2 枚（1 行 × 2 列）')
    expect(Array.from(host.querySelectorAll('.print-page')).map(page => page.textContent)).toEqual(['A1', 'A2'])
    expect(host.querySelectorAll('.print-page-overlap')).toHaveLength(1)
    const map = host.querySelector('.print-page-map')!
    expect(map.getAttribute('role')).toBe('img')
    expect(map.getAttribute('aria-label')).toBe('割り付けの図。A4 横 2 枚（1 行 × 2 列）。印刷するページ: A1、A2')
    expect(map.querySelector('img')!.getAttribute('src')).toBe('blob:art')
    expect(map.querySelector('svg')).toBeNull()
    expect(text()).not.toContain('省きました')
    expect(text()).toContain('2枚目以降は')
    await act(async () => appI18n.changeLanguage('en'))
    expect(host.querySelector('.print-pages-summary')!.textContent).toBe('A4 Landscape, 2 pages (1 row × 2 columns)')
    expect(text()).toContain('Trim the second and later pages')
  })

  it('keeps the map to the pages, and cuts off the background that none of them prints', async () => {
    pdf.preparePrintArtwork.mockImplementation(async () => ({ svg: new Blob(), bounds: { minX: -10, minY: -10, maxX: 277, maxY: 90 },
      content: { minX: 0, minY: 0, maxX: 267, maxY: 80 }, layoutName: '', issues: [] }))
    await show(); await choose('pdf')
    const map = host.querySelector<HTMLElement>('.print-page-map')!
    expect(map.style.aspectRatio).toBe('277 / 172')
    // The page shows 5mm on each side of the 267mm, and all of the margin above and below.
    const clip = map.querySelector('img')!.style.clipPath
    // The page is the second rectangle of the path: 5 corners after the point it starts from.
    const numbers = (clip.match(/-?[\d.]+(?=%)/g) ?? []).map(Number)
    expect(Math.min(...numbers.slice(14, 24).filter((_, index) => index % 2 === 0))).toBeCloseTo(5 / 287 * 100, 6)
    expect(Math.max(...numbers.slice(14, 24).filter((_, index) => index % 2 === 0))).toBeCloseTo(282 / 287 * 100, 6)
  })

  it('says how many blank pages are left out', async () => {
    pdf.preparePrintArtwork.mockImplementation(async () => ({ svg: new Blob(), bounds: { minX: 0, minY: 0, maxX: 811, maxY: 50 },
      content: { minX: 0, minY: 0, maxX: 811, maxY: 50 }, layoutName: '', issues: [],
      drawn: [{ minX: 0, minY: 0, maxX: 20, maxY: 20 }, { minX: 790, minY: 0, maxX: 811, maxY: 20 }] }))
    await show(); await choose('pdf')
    expect(host.querySelector('.print-pages-summary')!.textContent).toBe('A4 横 2 枚（1 行 × 3 列）')
    expect(text()).toContain('何も描かれない 1 ページは省きました。')
    expect(Array.from(host.querySelectorAll('.print-page')).map(page => page.textContent)).toEqual(['A1', 'A3'])
  })

  it('gives the join and phone advice only where it applies', async () => {
    await show(); await choose('pdf')
    expect(text()).toContain('用紙は A4 を選びます')
    expect(text()).toContain('100 mmの線を定規で測ってください')
    expect(text()).not.toContain('2枚目以降は')
    expect(text()).not.toContain('スマートフォンからの印刷')
    await act(async () => root.unmount())
    root = createRoot(host)
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })) })
    await show(); await choose('pdf')
    expect(text()).toContain('スマートフォンからの印刷')
  })

  it('shares groups and legends with the images, but keeps the two backgrounds apart', async () => {
    await show(); await choose('png')
    expect(radio('document')!.checked).toBe(true)
    await choose('pdf')
    await act(async () => checkbox('背景を白にする')!.click())
    await act(async () => checkbox('印字を表示')!.click())
    await choose('letter')
    await choose('png')
    expect(radio('document')!.checked).toBe(true)
    expect(checkbox('印字を表示')!.checked).toBe(false)
    await choose('transparent')
    await choose('pdf')
    expect(checkbox('背景を白にする')!.checked).toBe(false)
    expect(radio('letter')!.checked).toBe(true)
    expect(images.generatePngImage.mock.lastCall![1]).toMatchObject({ background: 'document', showLegends: false })
  })

  it('makes a PDF although the image padding is not valid', async () => {
    await show(); await choose('png')
    const padding = host.querySelector<HTMLInputElement>('.image-export-settings input[inputmode="decimal"]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(padding, 'abc')
      padding.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await choose('pdf'); await finish()
    expect(button('ダウンロード')!.disabled).toBe(false)
  })

  it('cancels and releases when the format changes and when the dialog closes', async () => {
    await show(); await choose('pdf')
    const first = makes.at(-1)!
    await choose('toml')
    expect(first.options.signal!.aborted).toBe(true)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:art')
    expect(host.querySelector('textarea[readonly]')).not.toBeNull()
    await act(async () => first.fail(new DOMException('', 'AbortError')))
    await choose('pdf')
    const second = makes.at(-1)!
    await act(async () => root.render(null))
    expect(second.options.signal!.aborted).toBe(true)
  })

  it('explains a layout without keys in words about printing, without a useless retry', async () => {
    pdf.preparePrintArtwork.mockRejectedValue(new ImageExportFailure([{ severity: 'error', code: 'image.empty', message: 'There are no keys.', path: 'keys' }]))
    await show(); await choose('pdf')
    expect(text()).toContain('印刷するキーやパーツがありません')
    expect(button('もう一度試す')).toBeUndefined()
    expect(host.querySelector('.print-page-map')).toBeNull()
    expect(button('ダウンロード')!.disabled).toBe(true)
  })

  it('gives the number of pages and the limit when there are too many, without a map', async () => {
    width = 20000
    await show(); await choose('pdf')
    expect(text()).toContain('この用紙では 75 枚になります。作れるのは 50 枚までです。大きい用紙を選ぶか')
    expect(host.querySelector('.print-page-map')).toBeNull()
    width = 100
  })

  it('words a failure for a PDF, with the original in the details, and can try again', async () => {
    await show(); await choose('pdf')
    await act(async () => makes.at(-1)!.fail(new ImageExportFailure([{ severity: 'error', code: 'image.canvas_unavailable', message: 'The canvas could not be painted.', path: 'canvas' }])))
    const failed = host.querySelector('.io-export-state')!
    expect(failed.textContent).toContain('このブラウザでは、このページの大きさを描けませんでした。')
    expect(failed.textContent).not.toMatch(/PNG|SVG/)
    expect(failed.querySelector('details')!.textContent).toContain('The canvas could not be painted.')
    await act(async () => button('もう一度試す')!.click())
    expect(document.activeElement).toBe(host.querySelector('p[role="status"]'))
    await finish()
    expect(button('ダウンロード')!.disabled).toBe(false)
  })
})
