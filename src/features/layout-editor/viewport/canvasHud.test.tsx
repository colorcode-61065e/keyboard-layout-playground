// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { appI18n } from '../../../shared/i18n/i18n'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { KeyboardLayout } from '../../../core/model/layout'
import type { SelectionState } from '../../../core/editor/selectionState'
import { EditorViewport } from './EditorViewport'
import { VIEWPORT_TOKENS } from '../../../core/viewport/tokens'

const fixture = () => {
  const layout = createDefaultLayout({ name: 'HUD test' })
  layout.keys = [
    createDefaultKey({ id: 'a', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } }),
    createDefaultKey({ id: 'b', position: { x: 2, y: 0 }, primary: { width: 1, height: 1 } }),
  ]
  return layout
}

let host: HTMLDivElement
let root: Root
let observers: Array<{ callback: ResizeObserverCallback; target?: Element }>
let current: KeyboardLayout

async function mount(selection: SelectionState, documentSession?: object) {
  current = fixture()
  await act(async () => root.render(<EditorViewport layout={current} initialSelection={selection}
    documentSession={documentSession} showMoveStatus showLifecycleStatus
    onLayoutChange={next => { current = next }} />))
  await act(async () => observers.forEach(observer => observer.target && observer.callback([
    { contentRect: { width: 390, height: 400 } } as ResizeObserverEntry,
  ], {} as ResizeObserver)))
}

const button = (name: string) => {
  const match = Array.from(host.querySelectorAll<HTMLButtonElement>('button'))
    .find(item => item.getAttribute('aria-label') === name || item.textContent === name)
  expect(match, name).toBeDefined()
  return match!
}
async function click(name: string) { await act(async () => button(name).click()) }
async function enter(input: HTMLInputElement, value: string) {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    setter.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

beforeEach(async () => {
  host = document.createElement('div'); document.body.append(host); root = createRoot(host); observers = []
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class {
    entry: { callback: ResizeObserverCallback; target?: Element }
    constructor(callback: ResizeObserverCallback) { this.entry = { callback }; observers.push(this.entry) }
    observe(target: Element) { this.entry.target = target }
    disconnect() { this.entry.target = undefined }
  })
  await act(async () => { await appI18n.changeLanguage('en') })
})
afterEach(async () => {
  await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals()
})

it('keeps screen-space HUD outside SVG, with contextual actions and decorative icons', async () => {
  await mount({ selectedKeyIds: [] })
  const region = host.querySelector('.canvas-region')!
  expect(region.children[0].tagName.toLowerCase()).toBe('svg')
  expect(region.children[1].classList.contains('canvas-hud')).toBe(true)
  expect(region.querySelector('.editor-viewport-svg .canvas-hud')).toBeNull()
  expect(region.querySelector('.hud-lifecycle')).toBeNull()
  expect(region.querySelector('.hud-transform')).toBeNull()
  expect(region.querySelector('[aria-label="Paste"]')).toBeNull()
  for (const slot of region.querySelectorAll('.hud-icon-slot')) {
    expect(slot.querySelector('button[aria-label]')).not.toBeNull()
    expect(slot.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    expect(slot.querySelector('.hud-tooltip[aria-hidden="true"]')).not.toBeNull()
  }
})

it('keeps Zoom limits and Fit on the existing viewport state', async () => {
  const layout = fixture()
  await act(async () => root.render(<EditorViewport layout={layout}
    initialState={{ centerWorld: { x: 0, y: 0 }, pixelsPerU: VIEWPORT_TOKENS.maxPixelsPerU }} />))
  await act(async () => observers.forEach(observer => observer.target && observer.callback([
    { contentRect: { width: 390, height: 400 } } as ResizeObserverEntry,
  ], {} as ResizeObserver)))
  const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
  expect(button('Zoom in').disabled).toBe(true)
  await click('Zoom out')
  expect(Number(svg.dataset.viewportPixelsPerU)).toBeLessThan(VIEWPORT_TOKENS.maxPixelsPerU)
  await click('Fit layout')
  expect(Number(svg.dataset.viewportPixelsPerU)).toBeGreaterThan(0)
  await act(async () => root.unmount())
  root = createRoot(host)
  observers = []
  await act(async () => root.render(<EditorViewport layout={layout}
    initialState={{ centerWorld: { x: 0, y: 0 }, pixelsPerU: VIEWPORT_TOKENS.minPixelsPerU }} />))
  expect(button('Zoom out').disabled).toBe(true)
})

it('uses the existing resize and rotation transactions from the expandable single-key panel', async () => {
  await mount({ selectedKeyIds: ['a'], activeKeyId: 'a' })
  const segment = host.querySelector('.transform-mode-controls')!
  expect(host.querySelector('.hud-transform')?.getAttribute('data-selection-kind')).toBe('single')
  expect([...segment.querySelectorAll('button')].map(item => item.getAttribute('aria-pressed'))).toEqual(['true', 'false'])
  expect(segment.querySelectorAll('button')).toHaveLength(2)
  expect(segment.contains(button('Fine controls'))).toBe(false)
  expect(segment.nextElementSibling).toBe(button('Fine controls'))
  expect(button('Resize').getAttribute('aria-pressed')).toBe('true')
  expect(button('Fine controls').getAttribute('aria-expanded')).toBe('false')
  expect(host.querySelector('.numeric-resize-controls')).toBeNull()
  await click('Fine controls')
  expect(button('Fine controls').getAttribute('aria-expanded')).toBe('true')
  expect(button('Close fine controls').querySelector('svg[aria-hidden="true"]')).not.toBeNull()
  const resize = host.querySelector('.numeric-resize-controls')!
  expect(resize.querySelector('input[aria-label="Primary width in u"]')).not.toBeNull()
  expect(resize.querySelector('input[aria-label="Primary height in u"]')).not.toBeNull()
  expect(resize.querySelector('span[aria-hidden="true"]')?.textContent).toBe('u')
  expect(resize.querySelector('button')?.textContent).toBe('Apply')
  await enter(resize.querySelector<HTMLInputElement>('[aria-label="Primary width in u"]')!, '0')
  await click('Apply')
  expect(resize.querySelector('.numeric-resize-error')?.textContent).toBe('Use values greater than 0.')
  expect(button('Close fine controls')).not.toBeNull()
  await enter(host.querySelector<HTMLInputElement>('[aria-label="Primary width in u"]')!, '1.5')
  await click('Apply')
  expect(current.keys[0].shape.primary.width).toBe(1.5)
  expect(button('Undo').disabled).toBe(false)
  await click('Rotate')
  expect([...segment.querySelectorAll('button')].map(item => item.getAttribute('aria-pressed'))).toEqual(['false', 'true'])
  expect(button('Fine controls').getAttribute('aria-expanded')).toBe('true')
  expect(host.querySelector('.numeric-resize-controls')).toBeNull()
  expect(host.querySelectorAll('.anchor-picker button')).toHaveLength(9)
  const rotationRow = host.querySelector('.numeric-rotation-controls .numeric-rotation-row')!
  expect(rotationRow.querySelector('label input[aria-label="Rotate by degrees"]')).not.toBeNull()
  expect(rotationRow.querySelector('span[aria-hidden="true"]')?.textContent).toBe('deg')
  expect(rotationRow.querySelector('button')?.textContent).toBe('Apply')
  await enter(rotationRow.querySelector('input')!, '361')
  expect(rotationRow.querySelector('input')?.getAttribute('aria-invalid')).toBe('true')
  expect(rotationRow.querySelector('button')?.hasAttribute('disabled')).toBe(true)
  expect(host.querySelector('.numeric-rotation-controls > .numeric-rotation-error')?.textContent).toBe('Use -360 to 360.')
  await click('Rotation anchor top-left')
  expect(button('Rotation anchor top-left').getAttribute('aria-pressed')).toBe('true')
  await enter(host.querySelector<HTMLInputElement>('[aria-label="Rotate by degrees"]')!, '90')
  await click('Apply')
  expect(current.keys[0].rotation).toBe(90)
  await click('Close fine controls')
  expect(button('Fine controls').getAttribute('aria-expanded')).toBe('false')
})

it('keeps multi-key rotation modes and open state through mode/locale changes, then closes on Selection and session replacement', async () => {
  const session = {}
  await mount({ selectedKeyIds: ['a', 'b'], activeKeyId: 'a' }, session)
  const segment = host.querySelector('.transform-mode-controls')!
  expect(host.querySelector('.hud-transform')?.getAttribute('data-selection-kind')).toBe('multi')
  expect([...segment.querySelectorAll('button')].map(item => item.getAttribute('aria-label'))).toEqual(['Rotate keys individually', 'Rotate selection'])
  expect([...segment.querySelectorAll('.transform-mode-label-full')].map(item => item.textContent)).toEqual(['Rotate individual', 'Rotate selection'])
  expect([...segment.querySelectorAll('.transform-mode-label-compact')].map(item => [...item.querySelectorAll('span')].map(line => line.textContent))).toEqual([['Rotate keys', 'individually'], ['Rotate', 'selection']])
  expect([...segment.querySelectorAll('.transform-mode-label-compact')].every(item => item.getAttribute('aria-hidden') === 'true')).toBe(true)
  expect([...segment.querySelectorAll('button')].map(item => item.getAttribute('aria-pressed'))).toEqual(['false', 'true'])
  expect(segment.nextElementSibling).toBe(button('Fine controls'))
  expect(button('Rotate selection').getAttribute('aria-pressed')).toBe('true')
  expect(host.querySelector('.transform-mode-controls')!.textContent).not.toContain('Resize')
  await click('Fine controls')
  expect(host.querySelectorAll('.anchor-picker button')).toHaveLength(9)
  await click('Rotate keys individually')
  expect([...segment.querySelectorAll('button')].map(item => item.getAttribute('aria-pressed'))).toEqual(['true', 'false'])
  expect(button('Fine controls').getAttribute('aria-expanded')).toBe('true')
  await act(async () => { await appI18n.changeLanguage('ja') })
  expect(button('詳細調整').getAttribute('aria-expanded')).toBe('true')
  expect(button('キーを個別に回転').getAttribute('aria-pressed')).toBe('true')
  expect([...segment.querySelectorAll('button')].map(item => item.getAttribute('aria-label'))).toEqual(['キーを個別に回転', '選択範囲を回転'])
  expect([...segment.querySelectorAll('.transform-mode-label-full')].map(item => item.textContent)).toEqual(['キーを個別に回転', '選択範囲を回転'])
  expect([...segment.querySelectorAll('.transform-mode-label-compact')].map(item => [...item.querySelectorAll('span')].map(line => line.textContent))).toEqual([['キーを個別に', '回転'], ['選択範囲を', '回転']])
  await enter(host.querySelector<HTMLInputElement>('input[aria-label="回転量（度）"]')!, '45')
  await click('適用')
  expect(current.keys.map(key => key.rotation)).toEqual([45, 45])
  await click('キーを複製')
  expect(button('詳細調整').getAttribute('aria-expanded')).toBe('false')
  expect(host.querySelector('.hud-feedback')?.textContent).toContain('複製')
  await act(async () => root.render(<EditorViewport layout={fixture()} initialSelection={{ selectedKeyIds: ['a'] }}
    documentSession={{}} showLifecycleStatus />))
  expect(host.querySelector('.hud-transform')).toBeNull()
})

it('isolates HUD pointerdown and keeps Clipboard availability and feedback on the HUD', async () => {
  await mount({ selectedKeyIds: ['a'], activeKeyId: 'a' })
  const svg = host.querySelector<SVGSVGElement>('.editor-viewport-svg')!
  const copy = button('Copy keys')
  await act(async () => {
    const event = new Event('pointerdown', { bubbles: true, cancelable: true })
    Object.assign(event, { pointerId: 7, pointerType: 'touch', button: 0, isPrimary: true, clientX: 20, clientY: 20 })
    copy.dispatchEvent(event)
  })
  expect(svg.dataset.pointerOwner).toBe('idle')
  expect(svg.dataset.moveState).toBe('idle')
  await click('Copy keys')
  expect(button('Paste').disabled).toBe(false)
  expect(host.querySelector('.hud-feedback')!.textContent).toContain('copied to the internal clipboard')
  expect(host.querySelector('.lifecycle-diagnostics')!.textContent).toContain('Internal clipboard:')
  await click('Fine controls')
  const widthInput = host.querySelector<HTMLInputElement>('input[aria-label="Primary width in u"]')!
  await act(async () => {
    const down = new Event('pointerdown', { bubbles: true, cancelable: true })
    Object.assign(down, { pointerId: 8, pointerType: 'pen', button: 0, isPrimary: true, clientX: 30, clientY: 30 })
    widthInput.dispatchEvent(down)
    widthInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }))
  })
  expect(svg.dataset.pointerOwner).toBe('idle')
  expect(current.keys).toHaveLength(2)
  await click('Paste')
  expect(host.querySelector('.hud-feedback')!.textContent).toContain('pasted from the internal clipboard')
  await click('Delete keys')
  expect(host.querySelector('.hud-feedback')!.textContent).toContain('deleted')
  expect(host.querySelector('.hud-lifecycle')).not.toBeNull()
  expect(button('Paste').disabled).toBe(false)
  expect(button('Duplicate keys').disabled).toBe(true)
})
