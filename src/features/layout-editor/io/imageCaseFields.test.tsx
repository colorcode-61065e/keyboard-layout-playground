// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { ImageExportSettings } from '../../../core/rendering/imageExport'
import type { KeyboardLayout } from '../../../core/model/layout'
import { appI18n } from '../../../shared/i18n/i18n'
import { legendFontExternalRenderSpec, resolveLegendFontPreset } from '../../../shared/legend-fonts/registry'
import { ExportDialog } from './ExportDialog'

const images = vi.hoisted(() => ({ generateSvgImage: vi.fn() }))
vi.mock('./svgImageExport', () => images)

let host: HTMLDivElement, root: Root
const close = vi.fn()
const preset = resolveLegendFontPreset('neutral')
const SESSION = {}
const TAGS = [{ id: 'left', name: '左手', color: '#8BC5E0' }, { id: 'right', name: '', color: '#C9B5DD' }]

function layoutWith(tags: KeyboardLayout['tags']) {
  const layout = createDefaultLayout({ name: '' })
  layout.keys = [createDefaultKey({ id: 'a', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })]
  layout.tags = tags
  return layout
}
let first: { layout: KeyboardLayout; revision: number }
const show = (layout: KeyboardLayout, revision = 1) => act(async () => {
  const snapshot = { layout, revision }
  if (revision === 1) first = snapshot
  root.render(<ExportDialog session={SESSION} initialSnapshot={first} revision={revision} getSnapshot={() => snapshot} isCurrent={() => true}
    clipboardWriter={{ isPending: () => false, write: vi.fn() }} close={close} exportLegendFont={legendFontExternalRenderSpec(preset)} exportFontPreset={preset} />)
})
const click = (element: HTMLElement) => act(async () => element.click())
const control = (name: string) => Array.from(document.querySelectorAll<HTMLElement>('label, button')).find(item => item.textContent!.trim() === name)!
const checkbox = (name: string) => control(name).querySelector('input')!
const radio = (value: string) => host.querySelector<HTMLInputElement>(`.image-case-fields input[value="${value}"]`)!
const text = () => host.querySelector('.image-export-settings')!.textContent
const generate = async () => {
  await click(Array.from(host.querySelectorAll<HTMLElement>('.image-export-settings button')).at(-1)!)
  return images.generateSvgImage.mock.calls.at(-1)![1] as ImageExportSettings
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }) })
  Object.assign(HTMLDialogElement.prototype, { showModal(this: HTMLDialogElement) { this.open = true } })
  Object.assign(URL, { revokeObjectURL: () => {} })
  close.mockClear()
  images.generateSvgImage.mockReset().mockImplementation(async () => ({ blob: new Blob(), svgText: '', previewUrl: 'blob:x',
    bounds: { width: 1, height: 1 }, hasText: false, issues: [] }))
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  await act(async () => { await appI18n.changeLanguage('ja') })
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals() })
const openSvg = async (tags = TAGS) => { await show(layoutWith(tags)); await click(host.querySelector<HTMLInputElement>('input[value="svg"]')!) }

describe('The case in the image settings', () => {
  it('is off at first, and shows its settings once it is on', async () => {
    await openSvg()
    expect(checkbox('ケースを描く').checked).toBe(false)
    expect(host.querySelector('.image-case-fields')).toBeNull()
    await click(checkbox('ケースを描く'))
    expect([radio('auto').checked, radio('tags').disabled]).toEqual([true, false])
    expect(host.querySelector<HTMLInputElement>('input[aria-label="ケースの色"]')!.value).toBe('#C9C7C2')
    expect((await generate()).case).toMatchObject({ show: true, range: 'auto' })
  })
  it('makes the finished image old with every change of what is drawn', async () => {
    await openSvg()
    const ready = () => text() !== null && host.textContent!.includes('SVG画像を生成しました')
    for (const change of [() => checkbox('ケースを描く'), () => radio('tags'), () => checkbox('左手'), () => checkbox('（名前なし）')]) {
      await generate(); expect(ready()).toBe(true)
      await click(change()); expect(ready()).toBe(false)
    }
  })
  it('does not offer tags to a layout without any, and says why', async () => {
    await openSvg([]); await click(checkbox('ケースを描く'))
    expect(radio('tags').disabled).toBe(true)
    expect(text()).toContain('このレイアウトにはタグがないため')
  })
  it('asks for a tag while none is chosen, and lets go of one that is gone', async () => {
    await openSvg(); await click(checkbox('ケースを描く')); await click(radio('tags'))
    expect(text()).toContain('タグを選ぶと、ケースが描かれます。')
    await click(checkbox('左手'))
    expect(text()).not.toContain('タグを選ぶと、ケースが描かれます。')
    await show(layoutWith([TAGS[1]]), 2); await show(layoutWith(TAGS), 3)
    expect(checkbox('左手').checked).toBe(false)
    await show(layoutWith([]), 4)
    expect(radio('auto').checked).toBe(true)
  })
  it('takes a chosen colour until it is given back, and Escape in the colour picker leaves the dialog open', async () => {
    await openSvg(); await click(checkbox('ケースを描く'))
    await click(host.querySelector<HTMLElement>('.inspector-color-picker')!)
    const hex = document.querySelector<HTMLInputElement>('.color-picker-hex input')!
    await act(async () => { hex.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })) })
    expect([document.querySelector('.color-picker-dialog'), close.mock.calls.length]).toEqual([null, 0])
    await click(host.querySelector<HTMLElement>('.inspector-color-picker')!)
    await act(async () => {
      const input = document.querySelector<HTMLInputElement>('.color-picker-hex input')!
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '#123456')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await click(document.querySelector<HTMLElement>('.color-picker-apply')!)
    expect((await generate()).case!.color).toBe('#123456')
    await click(control('自動の色に戻す'))
    expect((await generate()).case!.color).toBeUndefined()
  })
})
