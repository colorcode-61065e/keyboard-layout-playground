// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { appI18n } from '../../../shared/i18n/i18n'
import type { KeyboardLayout } from '../../../core/model/layout'
import { EditorViewport } from '../viewport/EditorViewport'
import { matrix } from '../viewport/testSvg'
import { renderToStaticMarkup } from 'react-dom/server'
import { StudioIcon } from '../../../shared/ui/StudioIcon'
import { LONG_PRESS_LINGER_MS, LONG_PRESS_MS } from '../../../shared/ui/IconTooltips'
import { TOOL_HINT_MS } from './PhoneCanvasControls'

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
    matches: (phoneScreen && media === '(max-width: 900px)') || (reducedMotion && media === '(prefers-reduced-motion: reduce)'),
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
  vi.useRealTimers()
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
    expect(button('Add object').getAttribute('aria-expanded')).toBe('false')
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
    const width = panel.querySelector<HTMLInputElement>('input[aria-label="Width in u"]')!
    expect(width.value).toBe('1')
    expect(panel.querySelector('input[aria-label="Height in u"]')).not.toBeNull()
    type(width, '0')
    click(button('Apply'))
    expect(panel.querySelector('.numeric-resize-error')?.textContent).toBe('Use values greater than 0.')
    type(width, '1.5')
    click(button('Apply'))
    expect(currentLayout.keys.find(key => key.id === 'a')!.shape.primary.width).toBe(1.5)

    click(button('Rotate'))
    expect(finePanel()?.querySelectorAll('.anchor-picker button')).toHaveLength(9)
    click(button('Rotation pivot Top left'))
    expect(button('Rotation pivot Top left').getAttribute('aria-pressed')).toBe('true')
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
    expect(finePanel()?.querySelector<HTMLInputElement>('input[aria-label="Width in u"]')?.value).toBe('1')
    tapKey('b')
    expect(detailSheet().hidden).toBe(true)
    expect(fineToggle().getAttribute('aria-pressed')).toBe('true')
    expect(finePanel()?.querySelector<HTMLInputElement>('input[aria-label="Width in u"]')?.value).toBe('2')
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
    expect(detailSheet().querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe('Objects')
  })

  describe('opening the closed detail sheet again on the selected key', () => {
    const closeSheet = () => click(detailSheet().querySelector('.floating-sheet-actions > button:last-child')!)

    it('opens it on a finger tap on the key that is still selected', () => {
      render()
      tapKey('a')
      expect(detailSheet().hidden).toBe(false)
      closeSheet()
      expect(detailSheet().hidden).toBe(true)
      tapKey('a')
      expect(detailSheet().hidden).toBe(false)
      expect(detailSheet().querySelector('.phone-sheet-chip')?.textContent).toBe('a')
    })

    it('keeps it closed when the finger drags the key instead', () => {
      render()
      tapKey('a')
      closeSheet()
      const key = host.querySelector('g[data-key-id="a"]')!
      const svg = host.querySelector('.editor-viewport-svg')!
      pointer(key, 'pointerdown', { clientX: 32, clientY: 32 })
      pointer(svg, 'pointermove', { clientX: 60, clientY: 32 })
      pointer(svg, 'pointermove', { clientX: 96, clientY: 32 })
      pointer(svg, 'pointerup', { clientX: 96, clientY: 32 })
      expect(currentLayout.keys.find(item => item.id === 'a')!.position.x).not.toBe(0)
      expect(detailSheet().hidden).toBe(true)
    })
  })

  describe('Escape closes the open thing nearest the front, one per press', () => {
    const escape = (target: Element) => act(() => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    })
    const picker = () => document.querySelector<HTMLDialogElement>('dialog.color-picker-dialog')
    const heading = (name: string) => [...detailSheet().querySelectorAll<HTMLButtonElement>('.inspector-accordion-heading button')]
      .find(item => item.querySelector('strong')?.textContent === name)!

    it('closes the color picker and leaves the detail sheet open under it', async () => {
      render()
      tapKey('a')
      expect(detailSheet().hidden).toBe(false)
      click(heading('Style'))
      const trigger = detailSheet().querySelector<HTMLButtonElement>('.inspector-color-picker')!
      click(trigger)
      expect(picker()).not.toBeNull()
      // Pressed inside the picker, which React's tree puts inside the sheet.
      escape(picker()!.querySelector('input')!)
      expect(picker()).toBeNull()
      expect(detailSheet().hidden).toBe(false)
      await act(async () => { await Promise.resolve() })
      expect(document.activeElement).toBe(trigger)
      // The next Escape closes the sheet.
      escape(trigger)
      expect(detailSheet().hidden).toBe(true)
    })

    it('closes the fine controls even with focus on the button that opens them', () => {
      render(true, ['a'])
      click(fineToggle())
      expect(finePanel()).not.toBeNull()
      act(() => fineToggle().focus())
      escape(fineToggle())
      expect(finePanel()).toBeNull()
      expect(fineToggle().getAttribute('aria-pressed')).toBe('false')
      expect(document.activeElement).toBe(fineToggle())
    })

    it('with the name of the focused button showing, hides only the name first, then closes the fine controls', () => {
      render(true, ['a'])
      click(fineToggle())
      act(() => fineToggle().focus())
      pointer(fineToggle(), 'pointerover', { pointerType: 'mouse' })
      expect($('.icon-tooltip')?.textContent).toBe('Fine controls')
      escape(fineToggle())
      expect($('.icon-tooltip')).toBeNull()
      expect(finePanel()).not.toBeNull()
      escape(fineToggle())
      expect(finePanel()).toBeNull()
      expect(document.activeElement).toBe(fineToggle())
    })

    it('with no name showing, closes the fine controls on the first Escape', () => {
      render(true, ['a'])
      click(fineToggle())
      act(() => fineToggle().focus())
      expect($('.icon-tooltip')).toBeNull()
      escape(fineToggle())
      expect(finePanel()).toBeNull()
      expect($('.icon-tooltip')).toBeNull()
    })

    it('first cancels an edit in progress, then closes the sheet', () => {
      render()
      tapKey('a')
      const field = detailSheet().querySelector<HTMLInputElement>('.key-inspector-content:not([hidden]) input[inputmode="decimal"]')!
      const before = field.value
      act(() => field.focus())
      type(field, '7')
      escape(field)
      expect(field.value).toBe(before)
      expect(detailSheet().hidden).toBe(false)
      escape(field)
      expect(detailSheet().hidden).toBe(true)
    })

    it('closes a menu opened over the detail sheet before the sheet', () => {
      render()
      tapKey('a')
      const more = button('More')
      click(more)
      expect(more.getAttribute('aria-expanded')).toBe('true')
      escape(document.activeElement ?? document.body)
      expect(more.getAttribute('aria-expanded')).toBe('false')
      expect(detailSheet().hidden).toBe(false)
      expect(document.activeElement).toBe(more)
    })
  })

  describe('names of icon-only buttons', () => {
    const tooltip = () => $('.icon-tooltip')
    const pressed = () => [...host.querySelectorAll('.phone-tool-button')].map(item => item.getAttribute('aria-pressed'))
    const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })

    it('shows the name after a long press, and the lifted finger does not switch the tool', () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
      render()
      const multi = button('Multi-select')
      pointer(multi, 'pointerdown', { pointerId: 5 })
      advance(LONG_PRESS_MS - 50)
      expect(tooltip()).toBeNull()
      advance(50)
      expect(tooltip()?.textContent).toBe('Multi-select')
      // Screen readers already have the aria-label: the bubble is hidden from them.
      expect(tooltip()?.getAttribute('aria-hidden')).toBe('true')
      pointer(multi, 'pointerup', { pointerId: 5 })
      click(multi, 1)
      expect(pressed()).toEqual(['true', 'false', 'false'])
      expect($('.phone-tool-hint')?.textContent).toBe('')
      advance(LONG_PRESS_LINGER_MS - 50)
      expect(tooltip()).not.toBeNull()
      advance(50)
      expect(tooltip()).toBeNull()
      // The next tap is a tap again.
      click(multi, 1)
      expect(pressed()).toEqual(['false', 'true', 'false'])
    })

    it('switches the tool on a short tap, then describes it above the toolbar for about 2.5 seconds', () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
      render()
      const multi = button('Multi-select')
      pointer(multi, 'pointerdown', { pointerId: 6 })
      advance(150)
      pointer(multi, 'pointerup', { pointerId: 6 })
      click(multi, 1)
      expect(tooltip()).toBeNull()
      expect(pressed()).toEqual(['false', 'true', 'false'])
      const hint = $('.phone-tool-hint')!
      expect(hint.getAttribute('role')).toBe('status')
      expect(hint.textContent).toBe('Multi-select Tapping a key adds it to the selection. Tap it again to remove it.')
      advance(1000)
      // A newer switch replaces the description and starts its time again.
      click(button('Move view'), 1)
      expect(hint.textContent).toBe('Move view Drag with one finger to move the view. Pinch with two fingers to zoom.')
      advance(TOOL_HINT_MS - 100)
      expect(hint.textContent).not.toBe('')
      advance(100)
      expect(hint.textContent).toBe('')
      // Choosing the tool already in use is not a switch.
      click(button('Move view'), 1)
      expect(hint.textContent).toBe('')
    })

    it('cancels a long press when the finger slides off the button', () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
      render()
      const pan = button('Move view')
      pointer(pan, 'pointerdown', { pointerId: 7, clientX: 0, clientY: 0 })
      pointer(pan, 'pointermove', { pointerId: 7, clientX: 200, clientY: 200 })
      advance(LONG_PRESS_MS * 2)
      expect(tooltip()).toBeNull()
    })

    it('stops the OS menu on a held icon button', () => {
      render()
      const event = new Event('contextmenu', { bubbles: true, cancelable: true })
      act(() => { button('Undo').dispatchEvent(event) })
      expect(event.defaultPrevented).toBe(true)
    })

    it('places the name 8px above a button, or below one near the top, inside the screen', () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
      render()
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
        const rect = (left: number, top: number, width: number, height: number) =>
          ({ left, top, right: left + width, bottom: top + height, x: left, y: top, width, height, toJSON: () => ({}) })
        if (this.classList.contains('icon-tooltip')) return rect(0, 0, 80, 26)
        if (this.getAttribute('aria-label') === 'More') return rect(300, 20, 48, 48)
        if (this.getAttribute('aria-label') === 'Select') return rect(4, 760, 48, 48)
        return rect(0, 0, 0, 0)
      })
      for (const [label, top, left, placement] of [['More', 76, 284, 'below'], ['Select', 726, 8, 'above']] as const) {
        pointer(button(label), 'pointerdown', { pointerId: 8 })
        advance(LONG_PRESS_MS)
        expect(tooltip()?.style.top, label).toBe(`${top}px`)
        expect(tooltip()?.style.left, label).toBe(`${left}px`)
        expect(tooltip()?.dataset.placement, label).toBe(placement)
        pointer(button(label), 'pointercancel', { pointerId: 8 })
        advance(LONG_PRESS_LINGER_MS)
      }
    })

    it('shows the name on hover until the pointer leaves, also over the bubble, and hides it on Escape', () => {
      render()
      const undo = button('Undo')
      pointer(undo, 'pointerover', { pointerType: 'mouse' })
      expect(tooltip()?.textContent).toBe('Undo')
      pointer(undo, 'pointerout', { pointerType: 'mouse', relatedTarget: tooltip() })
      expect(tooltip()).not.toBeNull()
      pointer(tooltip()!, 'pointerout', { pointerType: 'mouse', relatedTarget: host })
      expect(tooltip()).toBeNull()
      pointer(undo, 'pointerover', { pointerType: 'mouse' })
      act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
      expect(tooltip()).toBeNull()
    })

    it('gives no name to a button while what it opens is open, and hides the name when it opens', async () => {
      render()
      const more = button('More')
      pointer(more, 'pointerover', { pointerType: 'mouse' })
      expect(tooltip()?.textContent).toBe('More')
      click(more)
      expect(more.getAttribute('aria-expanded')).toBe('true')
      // The attribute is watched with a MutationObserver, whose records arrive in a microtask.
      await act(async () => {})
      expect(tooltip()).toBeNull()
      pointer(more, 'pointerout', { pointerType: 'mouse', relatedTarget: host })
      pointer(more, 'pointerover', { pointerType: 'mouse' })
      expect(tooltip()).toBeNull()
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
      pointer(more, 'pointerdown', { pointerId: 9 })
      act(() => { vi.advanceTimersByTime(LONG_PRESS_MS) })
      expect(tooltip()).toBeNull()
    })

    it('does not name buttons that show their text', () => {
      render(true, ['a'])
      pointer(button('Resize'), 'pointerover', { pointerType: 'mouse' })
      expect(tooltip()).toBeNull()
    })
  })

  it('puts Delete, Duplicate, Copy and Close in the heading of the detail sheet, and each works', () => {
    render()
    tapKey('a')
    const actions = [...detailSheet().querySelectorAll<HTMLButtonElement>('.floating-sheet-actions button')]
    // Delete is not beside Close.
    expect(actions.map(item => item.getAttribute('aria-label'))).toEqual(['Delete keys', 'Duplicate keys', 'Copy keys', 'Close'])
    expect(actions.map(item => item.classList.contains('phone-delete-button'))).toEqual([true, false, false, false])
    for (const [index, icon] of (['delete', 'duplicate', 'copy'] as const).entries()) {
      expect(actions[index].innerHTML).toBe(renderToStaticMarkup(<StudioIcon name={icon} />))
      expect(actions[index].hasAttribute('data-inspector-navigation')).toBe(true)
      expect(actions[index].hasAttribute('data-lifecycle-intent')).toBe(true)
    }
    const before = currentLayout.keys.length
    click(button('Duplicate keys'))
    expect(currentLayout.keys).toHaveLength(before + 1)
    click(button('Copy keys'))
    click(button('More'))
    click(button('Paste'))
    expect(currentLayout.keys).toHaveLength(before + 2)
    click(button('Delete keys'))
    expect(currentLayout.keys).toHaveLength(before + 1)
  })

  it('says how many keys are selected right of the title of the detail sheet, in short', () => {
    render(true, fixture().keys.slice(0, 2).map(key => key.id))
    const chip = detailSheet().querySelector('.phone-sheet-chip')!
    expect(chip.previousElementSibling).toBe(detailSheet().querySelector('.floating-sheet-title'))
    expect(chip.textContent).toBe('2 keys')
  })

  it('shows no name on the open More button', () => {
    render()
    click(button('More'))
    expect(button('More').getAttribute('aria-expanded')).toBe('true')
    pointer(button('More'), 'pointerover', { pointerType: 'mouse' })
    expect($('.icon-tooltip')).toBeNull()
  })

  it('draws Settings in the More menu with the gear, not the fine controls sliders', () => {
    render()
    click(button('More'))
    const icon = button('Settings').querySelector('svg')!.outerHTML
    expect(icon).toBe(renderToStaticMarkup(<StudioIcon name="settings" size={20} />))
    expect(icon).not.toBe(renderToStaticMarkup(<StudioIcon name="sliders" size={20} />))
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
    expect($('.editor-viewport-desk')).not.toBeNull()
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

  describe('Back to the menu', () => {
    const screens = [['New', 'New layout'], ['New from template…', 'Layout templates'], ['Import…', 'Import layout'], ['Export…', 'Export layout'],
      ['Controls', 'Controls'], ['About this page', 'About this page']] as const
    const menuItem = (label: string) => [...host.querySelectorAll<HTMLButtonElement>('.mobile-menu-card button')].find(item => item.textContent === label)!
    const menuOpen = () => !$('.mobile-menu-card')!.hidden
    const dialog = () => $<HTMLDialogElement>('dialog.document-dialog')
    const opened = () => dialog() ?? $('.floating-sheet:not([hidden])')
    const open = (label: string) => { click(button('Menu')); click(menuItem(label)) }
    const frame = () => act(async () => { await new Promise(resolve => requestAnimationFrame(resolve)) })
    const send = (target: Element, type: string, bubbles = false) => {
      const event = new Event(type, { bubbles, cancelable: true })
      act(() => { target.dispatchEvent(event) })
      return event
    }
    beforeEach(() => {
      // jsdom has no showModal.
      Object.assign(HTMLDialogElement.prototype, { showModal(this: HTMLDialogElement) { this.open = true } })
    })
    afterEach(() => { Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal') })

    it.each(screens)('closes %s and opens the menu again on its item', async (label, title) => {
      render()
      open(label)
      expect(opened()!.querySelector('h2')!.textContent).toBe(title)
      expect(menuOpen()).toBe(false)
      const back = opened()!.querySelector<HTMLButtonElement>('header button')!
      expect([back.textContent, back.getAttribute('aria-label')]).toEqual(['Back', 'Back to menu'])
      click(back)
      expect(opened()).toBeNull()
      expect(menuOpen()).toBe(true)
      await frame()
      expect(document.activeElement).toBe(menuItem(label))
    })
    it('leads to the Playground with Close, and the next opening of the menu starts at its first item', async () => {
      render()
      open('Export…'); click(button('Back to menu'))
      click(menuItem('Import…')); click(button('Close dialog'))
      await frame()
      expect([opened(), menuOpen()]).toEqual([null, false])
      expect(document.activeElement).toBe(button('Menu'))
      click(button('Menu'))
      expect(document.activeElement).toBe(menuItem('New'))
    })
    it('goes back once on the back gesture of Android, but not on a file choice given up', () => {
      render()
      open('Import…')
      expect(send($('dialog input[type="file"]')!, 'cancel', true).defaultPrevented).toBe(false)
      expect(dialog()).not.toBeNull()
      expect(send(dialog()!, 'cancel').defaultPrevented).toBe(true)
      expect([dialog(), menuOpen()]).toEqual([null, true])
      // Closed by the browser without asking first.
      click(menuItem('New')); send(dialog()!, 'close')
      expect([dialog(), menuOpen()]).toEqual([null, true])
    })
    it('closes with Escape, as before', () => {
      render()
      open('New from template…')
      act(() => { dialog()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })) })
      expect([dialog(), menuOpen()]).toEqual([null, false])
    })
    it('has no Back in a dialog opened from the PC menu, where the back gesture closes it', () => {
      phoneScreen = false
      render()
      click(button('File')); click(button('Export…'))
      expect(dialog()!.querySelector('.back-button')).toBeNull()
      send(dialog()!, 'cancel')
      expect(dialog()).toBeNull()
    })
    describe.each([['Controls', '.phone-help-sheet'], ['About this page', '.phone-about-sheet']])('the sheet %s', (label, selector) => {
      const sheet = () => $(selector)!
      const escape = () => act(() => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })) })
      /** Stands in for the browser's: only the newest one that is still there gets the back gesture. */
      class FakeCloseWatcher extends EventTarget {
        static live: FakeCloseWatcher[] = []
        constructor() { super(); FakeCloseWatcher.live.push(this) }
        destroy() { FakeCloseWatcher.live = FakeCloseWatcher.live.filter(item => item !== this) }
        requestClose() { this.destroy(); this.dispatchEvent(new Event('close')) }
      }
      const goBack = () => act(() => { FakeCloseWatcher.live.at(-1)!.requestClose() })
      beforeEach(() => { FakeCloseWatcher.live = []; vi.stubGlobal('CloseWatcher', FakeCloseWatcher) })

      it('gives its title the focus without scrolling, also when it is chosen again while open', () => {
        const focus = vi.spyOn(HTMLElement.prototype, 'focus')
        render(); open(label)
        expect(document.activeElement).toBe(sheet().querySelector('h2'))
        expect(focus).toHaveBeenLastCalledWith({ preventScroll: true })
        open(label)
        expect(document.activeElement).toBe(sheet().querySelector('h2'))
      })
      it.each(['Close', 'Escape'])('gives the focus back to the menu button on %s, without the menu or its name', how => {
        render(); open(label)
        const matches = Element.prototype.matches
        // jsdom has no focus made visible by the keyboard.
        vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, query) {
          return query === ':focus-visible' ? this === document.activeElement : matches.call(this, query)
        })
        if (how === 'Escape') escape()
        else click(sheet().querySelector('button[aria-label="Close"]')!)
        expect([opened(), menuOpen()]).toEqual([null, false])
        expect(document.activeElement).toBe(button('Menu'))
        expect($('.icon-tooltip')).toBeNull()
        expect(FakeCloseWatcher.live).toEqual([])
      })
      it('goes back to the menu on the back gesture of Android, every time', () => {
        render()
        for (let time = 0; time < 3; time += 1) {
          open(label)
          expect(FakeCloseWatcher.live).toHaveLength(1)
          goBack()
          expect([opened(), menuOpen()]).toEqual([null, true])
          expect(document.activeElement).toBe(menuItem(label))
          expect(FakeCloseWatcher.live).toEqual([])
          click(button('Close menu'))
          open(label); click(sheet().querySelector('button[aria-label="Close"]')!)
        }
      })
      it('leaves nothing listening for the back gesture once the page is gone', () => {
        render(); open(label)
        act(() => root.render(null))
        expect(FakeCloseWatcher.live).toEqual([])
      })
      it('opens and closes in a browser without CloseWatcher', () => {
        vi.stubGlobal('CloseWatcher', undefined)
        render(); open(label)
        expect(document.activeElement).toBe(sheet().querySelector('h2'))
        escape()
        expect(opened()).toBeNull()
      })
    })
    it('leaves the focus and the back gesture alone in the other sheets', () => {
      const watcher = vi.fn()
      vi.stubGlobal('CloseWatcher', watcher)
      render()
      const add = button('Add object')
      add.focus(); click(add)
      expect(document.activeElement).toBe(add)
      expect($('.phone-add-sheet h2')!.hasAttribute('tabindex')).toBe(false)
      expect(watcher).not.toHaveBeenCalled()
    })
    it('has no Back in the sheets for adding a key and for details', () => {
      render(true, ['a'])
      click(button('Add object'))
      expect($('.phone-add-sheet:not([hidden])')).not.toBeNull()
      expect($('.phone-add-sheet .back-button, .phone-detail-sheet .back-button')).toBeNull()
    })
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

  it('opens the Add object sheet from the button and closes it again', () => {
    render()
    click(button('Add object'))
    expect(button('Add object').getAttribute('aria-expanded')).toBe('true')
    const sheet = $('.phone-add-sheet')!
    expect(sheet.hidden).toBe(false)
    expect(sheet.querySelector('h2')?.textContent).toBe('Add object')
    expect(sheet.querySelectorAll('.key-palette-preset').length).toBeGreaterThan(0)
    click(sheet.querySelector('.floating-sheet-actions > button')!)
    expect(sheet.hidden).toBe(true)
  })

  it('places a whole set with two taps: every key selected, in no group, and undone at once', async () => {
    render()
    // jsdom tells the window it lost the focus when an element takes it from the body, which a browser does not.
    act(() => $<SVGSVGElement & HTMLElement>('.editor-viewport-svg')!.focus())
    click(button('Add object'))
    const sheet = $('.phone-add-sheet')!
    const set = [...sheet.querySelectorAll<HTMLElement>('.key-palette-kind button, .key-palette-kind [role="radio"], .key-palette-kind input')]
      .find(item => (item.closest('label') ?? item).textContent?.trim() === 'Key sets')!
    click(set)
    // The line with the size is for the PC.
    expect(sheet.querySelector('.key-set-settings')).not.toBeNull()
    expect(sheet.querySelector('.key-set-detail')).toBeNull()
    click(sheet.querySelector('.key-set-card')!)
    // The cards fold on the PC only.
    expect(sheet.querySelectorAll('.key-set-card')).toHaveLength(12)
    expect($('.phone-placement-banner')?.textContent).toContain('Placing Blank 5 × 5 (25 keys)')
    // Two phrases on two lines, and one name.
    expect(button('Cancel placement').innerHTML).toBe('Cancel <wbr>placement')
    const svg = $('.editor-viewport-svg')!
    const [x, y, width, height] = svg.getAttribute('viewBox')!.split(' ').map(Number)
    Object.defineProperty(svg, 'viewBox', { value: { baseVal: { x, y, width, height } } })
    document.elementFromPoint = () => svg
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, right: 2000, bottom: 2000, width: 2000, height: 2000, x: 0, y: 0, toJSON: () => ({}) })
    pointer(svg, 'pointerdown', { clientX: 640, clientY: 640 })
    pointer(svg, 'pointerup', { clientX: 640, clientY: 640 })
    await act(async () => { await Promise.resolve() })
    expect(currentLayout.keys).toHaveLength(27)
    expect(currentLayout.keys.slice(2).every(key => key.groupId === undefined)).toBe(true)
    expect(currentLayout.keys[2].position).toEqual({ x: 7.5, y: 7.5 })
    expect(currentLayout.groups).toEqual([])
    expect(host.textContent).toContain('25 keys added.')
    expect(detailSheet().querySelector('.phone-sheet-chip')?.textContent).toContain('25')
    click(button('Undo'))
    expect(currentLayout.keys.map(key => key.id)).toEqual(['a', 'b'])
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
