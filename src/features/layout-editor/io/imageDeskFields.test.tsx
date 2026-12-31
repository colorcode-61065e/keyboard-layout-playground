// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { ImageExportSettings } from '../../../core/rendering/imageExport'
import { appI18n } from '../../../shared/i18n/i18n'
import { legendFontExternalRenderSpec, resolveLegendFontPreset } from '../../../shared/legend-fonts/registry'
import { ExportDialog } from './ExportDialog'

const images = vi.hoisted(() => ({ generateSvgImage: vi.fn(), generatePngImage: vi.fn() }))
vi.mock('./svgImageExport', () => ({ generateSvgImage: images.generateSvgImage }))
vi.mock('./pngImageExport', () => ({ generatePngImage: images.generatePngImage }))

let host: HTMLDivElement, root: Root
const preset = resolveLegendFontPreset('neutral')
const SESSION = {}
const open = async (format: 'svg' | 'png', keyWidth = 1) => {
  const layout = createDefaultLayout({ name: '' })
  layout.keys = [createDefaultKey({ id: 'a', position: { x: 0, y: 0 }, primary: { width: keyWidth, height: 1 } })]
  const snapshot = { layout, revision: 1 }
  await act(async () => root.render(<ExportDialog session={SESSION} initialSnapshot={snapshot} revision={1} getSnapshot={() => snapshot} isCurrent={() => true}
    clipboardWriter={{ isPending: () => false, write: vi.fn() }} close={() => {}} exportLegendFont={legendFontExternalRenderSpec(preset)} exportFontPreset={preset} />))
  await choose(format)
}
const click = (element: HTMLElement) => act(async () => element.click())
const radio = (value: string) => host.querySelector<HTMLInputElement>(`input[type="radio"][value="${value}"]`)!
const choose = (value: string) => click(radio(value))
const checkbox = (name: string) => Array.from(host.querySelectorAll('label')).find(item => item.textContent!.trim() === name)!.querySelector('input')!
const text = () => host.querySelector('.image-export-settings')!.textContent!
const padding = () => host.querySelector<HTMLInputElement>('.image-export-settings input[type="text"][inputmode="decimal"]')
const type = (input: HTMLInputElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
})
const download = () => Array.from(host.querySelectorAll<HTMLButtonElement>('footer button')).find(item => item.textContent === 'ダウンロード')!
const make = () => click(Array.from(host.querySelectorAll<HTMLElement>('.image-export-settings button')).at(-1)!)
const lastSvg = () => images.generateSvgImage.mock.calls.at(-1)![1] as ImageExportSettings

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }) })
  Object.assign(HTMLDialogElement.prototype, { showModal(this: HTMLDialogElement) { this.open = true } })
  Object.assign(URL, { revokeObjectURL: () => {} })
  const image = { blob: new Blob(), previewUrl: 'blob:x', bounds: { width: 1920, height: 1080 }, hasText: false, issues: [] }
  images.generateSvgImage.mockReset().mockResolvedValue({ ...image, svgText: '' })
  images.generatePngImage.mockReset().mockResolvedValue({ ...image, mimeType: 'image/png' })
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  await act(async () => { await appI18n.changeLanguage('ja') })
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals() })

describe('The desk in the image settings', () => {
  it('is not chosen at first, and has its own settings in place of the padding and the background', async () => {
    await open('svg')
    expect(radio('plain').checked).toBe(true)
    expect(text()).not.toContain('デスクの色')
    await choose('desk')
    for (const label of ['デスクの色', 'デスクマットの大きさ', 'マウスを置く', '縦横比']) expect(text()).toContain(label)
    expect(padding()).toBeNull()
    expect([radio('transparent'), radio('auto')?.closest('.image-case-fields') === null]).toEqual([null, false])
    expect([radio('light-wood').checked, radio('600x300').checked, radio('16:9').checked, checkbox('マウスを置く').checked]).toEqual([true, true, true, true])
  })
  it('turns the case on, which can be turned off again and stays on afterwards', async () => {
    await open('svg')
    await choose('desk')
    expect(checkbox('ケースを描く').checked).toBe(true)
    await click(checkbox('ケースを描く'))
    await make()
    expect(lastSvg()).toMatchObject({ desk: { show: true }, case: { show: false } })
    await click(checkbox('ケースを描く')); await choose('plain')
    expect(checkbox('ケースを描く').checked).toBe(true)
  })
  it('keeps the settings of both, and each its aspect ratio', async () => {
    await open('svg')
    await type(padding()!, '3'); await choose('transparent'); await choose('4:3')
    await choose('desk')
    expect(radio('16:9').checked).toBe(true)
    await choose('1:1'); await choose('black'); await choose('800x300'); await click(checkbox('マウスを置く'))
    await choose('plain')
    expect([padding()!.value, radio('transparent').checked, radio('4:3').checked]).toEqual(['3', true, true])
    await choose('desk')
    expect([radio('1:1').checked, radio('black').checked, radio('800x300').checked, checkbox('マウスを置く').checked]).toEqual([true, true, true, false])
    await make()
    expect(lastSvg()).toMatchObject({ padding: 3, background: 'transparent', aspectRatio: '4:3', desk: { show: true, color: 'black', mat: '800x300', mouse: false, aspectRatio: '1:1' } })
  })
  it('is not held up by a padding that is being typed', async () => {
    await open('svg')
    await type(padding()!, 'x')
    await choose('desk'); await make()
    expect(lastSvg()).toMatchObject({ desk: { show: true }, padding: .5 })
    await choose('plain')
    expect(padding()!.value).toBe('x')
  })
  it('makes an image old with every setting', async () => {
    await open('png')
    await choose('desk')
    for (const value of ['dark-wood', '900x400', '4:3', '2560']) {
      await make()
      expect(download().disabled).toBe(false)
      await choose(value)
      expect(download().disabled).toBe(true)
    }
    for (const step of [() => click(checkbox('マウスを置く')), () => choose('plain'), () => choose('desk')]) {
      await make()
      expect(download().disabled).toBe(false)
      await step()
      expect(download().disabled).toBe(true)
    }
  })
  it('sizes a PNG by its width, and says it in pixels alone', async () => {
    await open('png')
    expect(images.generatePngImage.mock.calls.at(-1)![3]).toBe(150)
    await choose('desk')
    expect([radio('150'), radio('1920').checked, text().includes('解像度')]).toEqual([null, true, false])
    await choose('3840'); await make()
    expect(images.generatePngImage.mock.calls.at(-1)![3]).toEqual({ width: 3840 })
    expect(host.querySelector('.io-export-state p')!.textContent).toBe('1920 × 1080 px')
    await choose('plain'); await make()
    expect(images.generatePngImage.mock.calls.at(-1)![3]).toBe(150)
  })
  it('says that the keyboard reaches past the mat, until it fits', async () => {
    const notice = 'キーボードがデスクマットからはみ出しています。'
    await open('svg', 30)
    await choose('desk')
    await act(async () => { await vi.waitFor(() => expect(text()).toContain(notice)) })
    await choose('800x300')
    await act(async () => { await vi.waitFor(() => expect(text()).not.toContain(notice)) })
    await choose('600x300')
    await act(async () => { await vi.waitFor(() => expect(text()).toContain(notice + '大きいマットを選ぶか、マウスを外してください。')) })
    await click(checkbox('マウスを置く'))
    await act(async () => { await vi.waitFor(() => expect(text()).not.toContain(notice)) })
    await make()
    expect(download().disabled).toBe(false)
  })
})
