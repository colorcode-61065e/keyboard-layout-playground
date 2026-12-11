// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { appI18n } from '../../../shared/i18n/i18n'
import { EditorViewport } from '../viewport/EditorViewport'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const fixture = () => {
  const layout = createDefaultLayout({ name: 'Phone' })
  layout.keys = [createDefaultKey({ id: 'a', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })]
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
beforeEach(async () => {
  await appI18n.changeLanguage('en')
  phoneScreen = true
  vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: phoneScreen && media === '(max-width: 600px)',
    addEventListener: vi.fn(), removeEventListener: vi.fn() }))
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
  vi.unstubAllGlobals()
})

const render = (withPhone = true, selected: string[] = []) => act(() => root.render(<EditorViewport layout={fixture()} showInspector
  initialState={{ centerWorld: { x: 0, y: 0 }, pixelsPerU: 64 }} phone={withPhone ? phone : undefined}
  initialSelection={{ selectedKeyIds: selected, activeKeyId: selected[0] }} />))
const $ = <T extends Element = HTMLElement>(selector: string) => host.querySelector<T>(selector)
const button = (label: string) => [...host.querySelectorAll<HTMLButtonElement>('button')]
  .find(item => item.getAttribute('aria-label') === label || item.textContent?.trim() === label)!
const click = (target: Element, detail = 0) => act(() => {
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }))
})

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

  it('shows only the Resize / Rotate switch for a selection: numbers are set in the detail sheet', () => {
    render(true, ['a'])
    const row = $('.hud-transform-phone .hud-transform-row')!
    expect([...row.querySelectorAll('button')].map(item => item.textContent)).toEqual(['Resize', 'Rotate'])
    expect($('.hud-fine-toggle')).toBeNull()
    expect($('.hud-fine-panel')).toBeNull()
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
