// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { appI18n } from '../../../shared/i18n/i18n'
import type { KeyboardLayout } from '../../../core/model/layout'
import { EditorViewport } from '../viewport/EditorViewport'
import { matrix } from '../viewport/testSvg'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const fixture = () => {
  const layout = createDefaultLayout({ name: 'Phone' })
  layout.keys = [
    createDefaultKey({ id: 'a', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } }),
    createDefaultKey({ id: 'b', position: { x: 2, y: 0 }, primary: { width: 2, height: 1 } }),
  ]
  return layout
}
const phone = {
  pageTitle: 'Playground',
  pagesMenu: <section data-testid="pages">pages</section>,
  menuFooter: <div data-testid="footer">footer</div>,
  about: <p data-testid="about">about</p>,
}

let host: HTMLDivElement
let root: Root
let phoneScreen = true
let reducedMotion = false
let currentLayout: KeyboardLayout
const captures = new Set<number>()
beforeEach(async () => {
  await appI18n.changeLanguage('en')
  phoneScreen = true
  reducedMotion = false
  vi.stubGlobal('matchMedia', (media: string) => ({ media,
    matches: (phoneScreen && media === '(max-width: 600px)') || (reducedMotion && media === '(prefers-reduced-motion: reduce)'),
    addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  // One u is 64 client px from the canvas origin, whatever the view: enough to tap a key.
  Object.assign(SVGSVGElement.prototype, {
    getScreenCTM: () => matrix(64, 0, 0, 64, 0, 0),
    createSVGPoint: () => ({ x: 0, y: 0, matrixTransform(m: ReturnType<typeof matrix>) {
      return { x: m.a * this.x + m.c * this.y + m.e, y: m.b * this.x + m.d * this.y + m.f }
    } }),
    setPointerCapture: (pointerId: number) => captures.add(pointerId),
    hasPointerCapture: (pointerId: number) => captures.has(pointerId),
    releasePointerCapture: (pointerId: number) => captures.delete(pointerId),
  })
  // A measured canvas, as a phone's would be.
  vi.stubGlobal('ResizeObserver', class {
    readonly callback: ResizeObserverCallback
    constructor(callback: ResizeObserverCallback) { this.callback = callback }
    observe() { this.callback([{ contentRect: { width: 374, height: 760 } } as ResizeObserverEntry], this as unknown as ResizeObserver) }
    unobserve() {}
    disconnect() {}
  })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  captures.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const render = (withPhone = true, selected: string[] = []) => {
  currentLayout = fixture()
  act(() => root.render(<EditorViewport layout={currentLayout} showInspector
    initialState={{ centerWorld: { x: 0, y: 0 }, pixelsPerU: 64 }} phone={withPhone ? phone : undefined}
    initialSelection={{ selectedKeyIds: selected, activeKeyId: selected[0] }} onLayoutChange={next => { currentLayout = next }} />))
}
const $ = <T extends Element = HTMLElement>(selector: string) => host.querySelector<T>(selector)
const button = (label: string) => [...host.querySelectorAll<HTMLButtonElement>('button')]
  .find(item => item.getAttribute('aria-label') === label || item.textContent?.trim() === label)!
const click = (target: Element, detail = 0) => act(() => {
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }))
})
const pointer = (target: Element, type: string, extras: Record<string, unknown> = {}) => act(() => {
  const event = new Event(type, { bubbles: true, cancelable: true, composed: true })
  Object.assign(event, { pointerId: 1, pointerType: 'touch', button: 0, buttons: type === 'pointerup' ? 0 : 1,
    isPrimary: true, ...extras })
  target.dispatchEvent(event)
})
/** A one-finger tap on a key, at the centre of its first u. */
const tapKey = (id: string) => {
  const key = host.querySelector(`g[data-key-id="${id}"]`)!
  const x = currentLayout.keys.find(item => item.id === id)!.position.x
  const at = { clientX: (x + .5) * 64, clientY: 32 }
  pointer(key, 'pointerdown', at)
  pointer(host.querySelector('.editor-viewport-svg')!, 'pointerup', at)
}
const type = (input: HTMLInputElement, value: string) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
})
const fineToggle = () => button('Fine controls')
const finePanel = () => $('.hud-fine-panel-phone')
const detailSheet = () => $('.phone-detail-sheet')!

describe('phone Playground layout', () => {
  it('replaces the PC chrome with the top bar, floating canvas controls and sheets', () => {
    render()
    expect($('.editor-viewport-phone')).not.toBeNull()
    expect($('.canvas-hud')).toBeNull()
    expect($('.editor-utilities')).toBeNull()
    expect($('.mobile-top-bar-title')?.textContent).toBe('Playground')
    expect(button('Undo')).toBeDefined()
    expect(button('Redo')).toBeDefined()
    // On a phone the Playground opens fitted to the layout, not at the stored zoom.
    expect($('.zoom-control-button')?.getAttribute('aria-label')).toMatch(/^Zoom \d+%$/)
    expect($('.zoom-control-button')?.getAttribute('aria-label')).not.toBe('Zoom 100%')
    expect(button('Add key').getAttribute('aria-expanded')).toBe('false')
  })

  it('puts the fine controls toggle, an icon in its own card, beside the Resize / Rotate switch', () => {
    render(true, ['a'])
    const row = $('.hud-transform-phone .hud-transform-row')!
    expect([...row.querySelectorAll('button')].map(item => item.textContent)).toEqual(['Resize', 'Rotate'])
    const toggle = fineToggle()
    expect(toggle.closest('.hud-fine-toggle-card')?.previousElementSibling).toBe(row)
    expect(toggle.textContent).toBe('')
    expect(toggle.querySelector('svg')).not.toBeNull()
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    expect(toggle.hasAttribute('aria-controls')).toBe(false)
    expect(finePanel()).toBeNull()
    // The PC text toggle and panel stay on the PC.
    expect($('.hud-fine-toggle')).toBeNull()
    expect($('.hud-fine-panel')).toBeNull()
  })

  it('opens the fine controls below the switch with the PC functions: size, then pivot and rotate by', () => {
    render(true, ['a'])
    click(fineToggle())
    expect(fineToggle().getAttribute('aria-pressed')).toBe('true')
    const panel = finePanel()!
    expect(fineToggle().getAttribute('aria-controls')).toBe(panel.id)
    expect(panel.getAttribute('aria-label')).toBe('Fine controls')
    const width = panel.querySelector<HTMLInputElement>('input[aria-label="Primary width in u"]')!
    expect(width.value).toBe('1')
    expect(panel.querySelector('input[aria-label="Primary height in u"]')).not.toBeNull()
    type(width, '0')
    click(button('Apply'))
    expect(panel.querySelector('.numeric-resize-error')?.textContent).toBe('Use values greater than 0.')
    type(width, '1.5')
    click(button('Apply'))
    expect(currentLayout.keys.find(key => key.id === 'a')!.shape.primary.width).toBe(1.5)

    click(button('Rotate'))
    expect(finePanel()?.querySelectorAll('.anchor-picker button')).toHaveLength(9)
    click(button('Rotation anchor top-left'))
    expect(button('Rotation anchor top-left').getAttribute('aria-pressed')).toBe('true')
    const rotateBy = finePanel()!.querySelector<HTMLInputElement>('input[aria-label="Rotate by degrees"]')!
    type(rotateBy, '400')
    expect(button('Apply').disabled).toBe(true)
    expect(finePanel()?.querySelector('.numeric-rotation-error')?.textContent).toBe('Use -360 to 360.')
    type(rotateBy, '15')
    click(button('Apply'))
    expect(currentLayout.keys.find(key => key.id === 'a')!.rotation).toBe(15)

    click(fineToggle())
    expect(fineToggle().getAttribute('aria-pressed')).toBe('false')
    expect(finePanel()).toBeNull()
  })

  it('opens one detail at a time: the fine controls and the detail sheet close each other', () => {
    render(true, ['a'])
    tapKey('b')
    expect(detailSheet().hidden).toBe(false)
    // Opening the fine controls closes the sheet.
    click(fineToggle())
    expect(detailSheet().hidden).toBe(true)
    // While they are open, a new selection updates them instead of opening the sheet.
    tapKey('a')
    expect(detailSheet().hidden).toBe(true)
    expect(finePanel()?.querySelector<HTMLInputElement>('input[aria-label="Primary width in u"]')?.value).toBe('1')
    tapKey('b')
    expect(detailSheet().hidden).toBe(true)
    expect(fineToggle().getAttribute('aria-pressed')).toBe('true')
    expect(finePanel()?.querySelector<HTMLInputElement>('input[aria-label="Primary width in u"]')?.value).toBe('2')
    // Opening the sheet from More closes them.
    click(button('More'))
    click(button('Groups & tags'))
    expect(detailSheet().hidden).toBe(false)
    expect(fineToggle().getAttribute('aria-pressed')).toBe('false')
    expect(finePanel()).toBeNull()
    click(detailSheet().querySelector('.floating-sheet-actions > button:last-child')!)
    expect(detailSheet().hidden).toBe(true)
    // Once they are closed, a new selection opens the sheet again.
    click(fineToggle())
    click(fineToggle())
    tapKey('a')
    expect(detailSheet().hidden).toBe(false)
    expect(detailSheet().querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe('Selected keys')
  })

  describe('keeping the selection in view below the open fine controls', () => {
    // The canvas is 374 × 760 (see ResizeObserver above): the toolbar starts at 700.
    const layoutCovers = (panelBottom: number) => vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const rect = (top: number, bottom: number) => ({ top, bottom, left: 0, right: 374, x: 0, y: top, width: 374, height: bottom - top, toJSON: () => ({}) })
      if (this.classList.contains('phone-canvas-top')) return rect(8, panelBottom)
      if (this.classList.contains('phone-canvas-toolbar')) return rect(700, 756)
      return rect(0, 760)
    })
    const view = () => {
      const svg = $('.editor-viewport-svg')!
      return { centerY: Number(svg.dataset.viewportCenterY), pixelsPerU: Number(svg.dataset.viewportPixelsPerU) }
    }
    // Canvas y of a world y, from the view's centre and scale.
    const canvasY = (worldY: number) => (worldY - view().centerY) * view().pixelsPerU + 760 / 2

    it('moves the view down, without zooming, when the panel covers the selection', () => {
      reducedMotion = true
      render(true, ['a'])
      const before = view()
      expect(canvasY(0)).toBeLessThan(560)
      layoutCovers(548)
      click(fineToggle())
      expect(view().pixelsPerU).toBe(before.pixelsPerU)
      expect(view().centerY).toBeLessThan(before.centerY)
      // The top of the key now sits 12px under the panel, and its bottom above the toolbar.
      expect(canvasY(0)).toBeCloseTo(560)
      expect(canvasY(1)).toBeLessThanOrEqual(700 - 12)
    })

    it('leaves the view alone when the selection already shows between the panel and the toolbar', () => {
      reducedMotion = true
      render(true, ['a'])
      const before = view()
      layoutCovers(120)
      click(fineToggle())
      expect(view()).toEqual(before)
    })
  })

  it('keeps the PC layout without phone chrome or on a wider screen', () => {
    render(false)
    expect($('.editor-viewport-phone')).toBeNull()
    expect($('.canvas-hud')).not.toBeNull()
    phoneScreen = false
    render()
    expect($('.editor-viewport-phone')).toBeNull()
  })

  it('opens the menu with the site pages, file actions, help, about and footer', () => {
    render()
    const menu = button('Menu')
    click(menu)
    expect(menu.getAttribute('aria-expanded')).toBe('true')
    expect(menu.getAttribute('aria-label')).toBe('Close menu')
    const card = $('.mobile-menu-card')!
    expect(card.hidden).toBe(false)
    expect(card.querySelector('[data-testid="pages"]')).not.toBeNull()
    expect(card.querySelector('[data-testid="footer"]')).not.toBeNull()
    expect([...card.querySelectorAll('.mobile-menu-button-item')].map(item => item.textContent))
      .toEqual(['New', 'New from template…', 'Import…', 'Export…', 'Controls', 'About this page'])
    click(button('About this page'))
    expect(card.hidden).toBe(true)
    expect($('.phone-about-sheet')?.hidden).toBe(false)
    expect($('[data-testid="about"]')).not.toBeNull()
  })

  it('switches between Select, Multi-select and Move view, one at a time', () => {
    render()
    const pressed = () => [...host.querySelectorAll('.phone-tool-button')].map(item => item.getAttribute('aria-pressed'))
    expect(pressed()).toEqual(['true', 'false', 'false'])
    click(button('Move view'))
    expect(pressed()).toEqual(['false', 'false', 'true'])
    expect($('.editor-viewport-svg')?.getAttribute('data-pan-tool')).toBe('true')
    click(button('Multi-select'))
    expect(pressed()).toEqual(['false', 'true', 'false'])
    expect($('.editor-viewport-svg')?.getAttribute('data-multi-select-mode')).toBe('true')
    expect($('.editor-viewport-svg')?.hasAttribute('data-pan-tool')).toBe(false)
  })

  it('opens the zoom card, closes it after Reset to 100%, and keeps it open for zoom steps', () => {
    render()
    const trigger = $<HTMLButtonElement>('.zoom-control-button')!
    click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    click(button('Reset to 100%'))
    expect(trigger.getAttribute('aria-label')).toBe('Zoom 100%')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    click(trigger)
    click(button('Zoom in'))
    expect(trigger.getAttribute('aria-label')).toBe('Zoom 125%')
    expect($('.zoom-control-card')?.hidden).toBe(false)
  })

  it('opens the Add key sheet from the button and closes it again', () => {
    render()
    click(button('Add key'))
    expect(button('Add key').getAttribute('aria-expanded')).toBe('true')
    const sheet = $('.phone-add-sheet')!
    expect(sheet.hidden).toBe(false)
    expect(sheet.querySelector('h2')?.textContent).toBe('Add key')
    expect(sheet.querySelectorAll('.key-palette-preset').length).toBeGreaterThan(0)
    click(sheet.querySelector('.floating-sheet-actions > button')!)
    expect(sheet.hidden).toBe(true)
  })

  it('opens the detail sheet on Settings from More, without a selection', () => {
    render()
    click(button('More'))
    click(button('Settings'))
    const sheet = $('.phone-detail-sheet')!
    expect(sheet.hidden).toBe(false)
    expect(sheet.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe('Settings')
    expect(sheet.querySelector('.key-inspector-sheet')).not.toBeNull()
  })

  it('ignores a pointer click that did not start inside a sheet, such as the tap that opened it', () => {
    render()
    click(button('More'))
    click(button('Settings'))
    const sheet = $('.phone-detail-sheet')!
    const close = sheet.querySelector<HTMLButtonElement>('.floating-sheet-actions > button:last-child')!
    click(close, 1)
    expect(sheet.hidden).toBe(false)
    act(() => { close.dispatchEvent(new Event('pointerdown', { bubbles: true })) })
    click(close, 1)
    expect(sheet.hidden).toBe(true)
  })
})
