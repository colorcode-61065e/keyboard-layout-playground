// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appI18n } from '../../../shared/i18n/i18n'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { KeyboardLayout } from '../../../core/model/layout'
import type { SelectionState } from '../../../core/editor/selectionState'
import { SiteNavSlotsContext } from '../../../shared/ui/siteNavSlots'
import { VIEWPORT_TOKENS } from '../../../core/viewport/tokens'
import { EditorViewport, type PhoneChrome } from './EditorViewport'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const fixture = () => {
  const layout = createDefaultLayout({ name: 'Desk test' })
  layout.keys = [
    createDefaultKey({ id: 'a', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } }),
    createDefaultKey({ id: 'b', position: { x: 2, y: 0 }, primary: { width: 1, height: 1 } }),
  ]
  return layout
}
const chrome: PhoneChrome = { pageTitle: 'Playground', pagesMenu: null, menuFooter: null, about: <p className="about-text">About text</p> }

let host: HTMLDivElement
let nav: HTMLDivElement
let root: Root
let observers: Array<{ callback: ResizeObserverCallback; target?: Element }>
let current: KeyboardLayout

async function mount(selection: SelectionState = { selectedKeyIds: [] }, options: { inNav?: boolean; layout?: KeyboardLayout } = {}) {
  current = options.layout ?? fixture()
  const brand = nav.querySelector<HTMLElement>('.brand')!
  const actions = nav.querySelector<HTMLElement>('.actions')!
  const editor = <EditorViewport layout={current} initialSelection={selection} showInspector showMoveStatus
    phone={options.inNav ? chrome : undefined} onLayoutChange={next => { current = next }} />
  await act(async () => root.render(options.inNav
    ? <SiteNavSlotsContext.Provider value={{ brand, actions }}>{editor}</SiteNavSlotsContext.Provider> : editor))
  await act(async () => observers.forEach(observer => observer.target && observer.callback([
    { contentRect: { width: 800, height: 600 } } as ResizeObserverEntry,
  ], {} as ResizeObserver)))
}
const all = () => [...document.querySelectorAll<HTMLButtonElement>('button')]
const button = (name: string) => {
  const match = all().find(item => item.getAttribute('aria-label') === name || item.textContent === name)
  expect(match, name).toBeDefined()
  return match!
}
const click = (target: HTMLElement) => act(async () => target.click())
const escape = () => act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
const $ = <T extends Element = HTMLElement>(selector: string) => host.querySelector<T>(selector)
async function enter(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

beforeEach(async () => {
  host = document.createElement('div'); document.body.append(host); root = createRoot(host); observers = []
  nav = document.createElement('div'); nav.setAttribute('data-icon-tooltips', '')
  nav.innerHTML = '<div class="brand"></div><div class="actions"></div>'
  document.body.prepend(nav)
  vi.stubGlobal('ResizeObserver', class {
    entry: { callback: ResizeObserverCallback; target?: Element }
    constructor(callback: ResizeObserverCallback) { this.entry = { callback }; observers.push(this.entry) }
    observe(target: Element) { this.entry.target = target }
    disconnect() { this.entry.target = undefined }
  })
  await act(async () => { await appI18n.changeLanguage('en') })
})
afterEach(async () => {
  await act(async () => root.unmount()); host.remove(); nav.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals()
})

describe('PC Playground layout', () => {
  it('puts the canvas card and the detail card side by side, with the floating parts on the canvas', async () => {
    await mount()
    const desk = $('.editor-viewport-desk')!
    expect(desk.classList.contains('editor-viewport-desk-with-detail')).toBe(true)
    expect(desk.hasAttribute('data-icon-tooltips')).toBe(true)
    const [canvas, detail] = [...desk.children].filter(child => child.matches('.editor-desk-canvas, .editor-detail-card'))
    expect(canvas.classList.contains('editor-desk-canvas')).toBe(true)
    expect(detail.classList.contains('editor-detail-card')).toBe(true)
    const region = canvas.querySelector('.canvas-region')!
    expect(region.querySelector(':scope > .editor-viewport-svg')).not.toBeNull()
    expect(region.querySelector(':scope > .phone-canvas-top')).not.toBeNull()
    // Bottom left: select, multi-select, move view | zoom out, the zoom, zoom in, fit.
    const toolbar = region.querySelector('.phone-canvas-toolbar')!
    expect([...toolbar.querySelectorAll('button')].map(item => item.getAttribute('aria-label')))
      .toEqual(['Select', 'Multi-select', 'Move view', 'Zoom out', 'Zoom in', 'Fit layout'])
    expect(toolbar.querySelector('.canvas-zoom-value')?.textContent).toBe('100%')
    expect(toolbar.querySelector('.zoom-control-button')).toBeNull()
    // Bottom right: "+ Add key".
    expect(region.querySelector('.editor-add-key-button')?.textContent).toBe('Add key')
    // No key selected: the pointer icon and the existing sentence.
    expect(detail.querySelector('.editor-card-title')?.textContent).toBe('Details')
    expect(detail.querySelector('.inspector-empty-state svg')).not.toBeNull()
    expect(detail.querySelector('.inspector-empty')?.textContent).toBe(appI18n.t('inspector.selection.empty'))
    expect(detail.querySelector('.phone-delete-button')).toBeNull()
    // The old HUD is gone.
    expect($('.canvas-hud')).toBeNull()
    expect($('.palette-disclosure')).toBeNull()
    expect($('.editor-pre-canvas')).toBeNull()
  })

  it('shows the selection in the card: the ID chip, Delete, Duplicate and Copy, and X/Y/W/H fields', async () => {
    await mount({ selectedKeyIds: ['a'], activeKeyId: 'a' })
    const detail = $('.editor-detail-card')!
    expect(detail.querySelector('.phone-sheet-chip')?.textContent).toBe('a')
    expect(detail.querySelector('.key-inspector-card')).not.toBeNull()
    expect(detail.querySelector('.inspector-geometry-box input[aria-label="Width (u)"]')).not.toBeNull()
    const actions = [...detail.querySelectorAll<HTMLButtonElement>('.editor-card-header button')]
    expect(actions.map(item => item.getAttribute('aria-label'))).toEqual(['Delete keys', 'Duplicate keys', 'Copy keys'])
    // Only Delete is red.
    expect(actions.map(item => item.classList.contains('phone-delete-button'))).toEqual([true, false, false])
    for (const action of actions) {
      expect(action.disabled).toBe(false)
      expect(action.hasAttribute('data-inspector-navigation')).toBe(true)
      expect(action.hasAttribute('data-lifecycle-intent')).toBe(true)
    }
    await click(button('Duplicate keys'))
    expect(current.keys).toHaveLength(3)
    await click(button('Delete keys'))
    expect(current.keys).toHaveLength(2)
  })

  it('says how many keys are selected right of the title, in short', async () => {
    await mount({ selectedKeyIds: ['a', 'b'], activeKeyId: 'a' })
    const chip = $('.editor-detail-card .phone-sheet-chip')!
    expect(chip.previousElementSibling).toBe($('.editor-detail-card .editor-card-title'))
    expect(chip.textContent).toBe('2 keys')
    await act(async () => { await appI18n.changeLanguage('ja') })
    expect(chip.textContent).toBe('キー2個')
  })

  it('disables Delete, Duplicate and Copy while a key is being placed', async () => {
    await mount({ selectedKeyIds: ['a'], activeKeyId: 'a' })
    await click($('.editor-add-key-button')!)
    await click(button('Place 1.50u'))
    for (const name of ['Delete keys', 'Duplicate keys', 'Copy keys']) expect(button(name).disabled, name).toBe(true)
  })

  it('puts File, Controls, Undo, Redo and Paste in the site navigation, and About right of the product name', async () => {
    await mount({ selectedKeyIds: ['a'], activeKeyId: 'a' }, { inNav: true })
    const actions = nav.querySelector('.actions .playground-nav-actions')!
    expect([...actions.querySelectorAll(':scope > .nav-popover > button, :scope > button')].map(item => item.getAttribute('aria-label')))
      .toEqual(['File', 'Controls', 'Undo', 'Redo', 'Paste'])
    expect($('.editor-desk-bar')).toBeNull()
    expect($('.editor-viewport-page')).not.toBeNull()
    // Paste is unavailable until something is copied.
    const paste = button('Paste')
    expect(paste.disabled).toBe(true)
    await click(button('Copy keys'))
    expect(paste.disabled).toBe(false)
    await click(paste)
    expect(current.keys).toHaveLength(3)
    await click(button('Undo'))
    expect(current.keys).toHaveLength(2)
    // About: the same contents as the phone sheet, in a popover with a heading.
    const about = nav.querySelector<HTMLButtonElement>('.brand button')!
    expect(about.getAttribute('aria-label')).toBe('About this page')
    expect(about.querySelector('path[d="M12 11v6M12 7.5h.01"]')).not.toBeNull()
    await click(about)
    expect(about.getAttribute('aria-expanded')).toBe('true')
    const panel = nav.querySelector<HTMLElement>(`#${CSS.escape(about.getAttribute('aria-controls')!)}`)!
    expect(panel.hidden).toBe(false)
    expect(panel.querySelector('.about-text')?.textContent).toBe('About text')
    await escape()
    expect(panel.hidden).toBe(true)
  })

  it('opens Controls below its button, scrolling inside, and closes it from outside', async () => {
    await mount({ selectedKeyIds: [] }, { inNav: true })
    const controls = button('Controls')
    expect(controls.querySelector('[data-collapsible-label]')?.textContent).toBe('Controls')
    await click(controls)
    const panel = nav.querySelector<HTMLElement>('.playground-controls-popover')!
    expect(panel.hidden).toBe(false)
    expect(panel.querySelectorAll('dl > div')).toHaveLength(10)
    await act(async () => { $('.editor-viewport-svg')!.dispatchEvent(new Event('pointerdown', { bubbles: true })) })
    expect(panel.hidden).toBe(true)
  })

  it('opens the add-key card above its button, accent with a close icon, and closes it with Escape', async () => {
    await mount()
    const add = $<HTMLButtonElement>('.editor-add-key-button')!
    const card = $<HTMLElement>('.editor-add-card')!
    expect(add.getAttribute('aria-expanded')).toBe('false')
    expect(card.hidden).toBe(true)
    await click(add)
    expect(add.getAttribute('aria-expanded')).toBe('true')
    expect(add.querySelector('path[d="M6 6l12 12M18 6 6 18"]')).not.toBeNull()
    expect(card.hidden).toBe(false)
    expect(card.querySelector('.editor-card-title')?.textContent).toBe('Add key')
    expect(card.querySelectorAll('.key-palette-preset')).toHaveLength(12)
    await click(button('Place 1.50u'))
    expect($('.phone-placement-banner')?.textContent).toContain('Place 1.50u')
    await act(async () => card.querySelector('button')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })))
    expect(card.hidden).toBe(true)
    expect($('.phone-placement-banner')).toBeNull()
    expect(document.activeElement).toBe(add)
  })

  describe('sets in the add-key card', () => {
    const card = () => $<HTMLElement>('.editor-add-card')!
    const kind = (name: string) => [...card().querySelectorAll<HTMLElement>('.key-palette-kind button, .key-palette-kind [role="radio"], .key-palette-kind input')]
      .find(item => (item.closest('label') ?? item).textContent?.trim() === name)!
    const detail = () => card().querySelector('.key-set-detail')?.textContent
    const blankPicture = () => card().querySelector('.key-set-card')!.querySelectorAll('.key-set-thumbnail rect')
    const openSets = async () => { await mount(); await click($('.editor-add-key-button')!); await click(kind('Set')) }

    it('opens on the keys, and shows the blank set with its settings and details', async () => {
      await mount()
      await click($('.editor-add-key-button')!)
      expect(card().querySelectorAll('.key-palette-preset')).toHaveLength(12)
      expect(card().querySelector('.key-set-card')).toBeNull()
      await click(kind('Set'))
      expect([...card().querySelectorAll('.key-palette-preset')].map(item => item.textContent)).toEqual(['Blank', 'Numpad', 'Alphas', 'Alphas (ortho)',
        'Numbers', 'Function row', 'Bottom row (6.25u)', 'Bottom row (7u)', 'Mods (left)', 'Mods (right)', 'Arrows', 'Navigation'])
      expect(blankPicture()).toHaveLength(25)
      expect(detail()).toBe('DSA / MX / 25 keys / 5 × 5u (95.3 × 95.3mm)')
      await click(button('Fewer columns'))
      expect(blankPicture()).toHaveLength(20)
      expect(detail()).toBe('DSA / MX / 20 keys / 4 × 5u (76.2 × 95.3mm)')
    })

    it('stops at 1 and at 20, without losing the focus', async () => {
      await openSets()
      const fewer = button('Fewer rows'), more = button('More rows')
      for (let index = 0; index < 6; index++) await click(fewer)
      expect(fewer.getAttribute('aria-disabled')).toBe('true')
      expect(fewer.disabled).toBe(false)
      expect(detail()).toContain('5 keys / 5 × 1u')
      for (let index = 0; index < 22; index++) await click(more)
      expect(more.getAttribute('aria-disabled')).toBe('true')
      expect(detail()).toContain('100 keys / 5 × 20u')
    })

    it('updates the banner while placing, cancels on a change of kind, and keeps the settings', async () => {
      await openSets()
      await click(card().querySelector<HTMLElement>('.key-set-card')!)
      expect(card().querySelector('.key-set-card')?.getAttribute('aria-pressed')).toBe('true')
      expect($('.phone-placement-banner')?.textContent).toContain('Placing Blank 5 × 5 (25 keys) · Esc to cancel')
      await click(button('Fewer rows'))
      expect($('.phone-placement-banner')?.textContent).toContain('Placing Blank 5 × 4 (20 keys)')
      await click(kind('Key'))
      expect($('.phone-placement-banner')).toBeNull()
      await click($('.editor-add-key-button')!)
      await click($('.editor-add-key-button')!)
      expect(card().querySelectorAll('.key-palette-preset')).toHaveLength(12)
      await click(kind('Set'))
      expect(detail()).toContain('20 keys / 5 × 4u')
    })
  })

  it('keeps the settings of the set chosen last, with one choice of legends for every set but the blank one', async () => {
    await mount()
    const card = $<HTMLElement>('.editor-add-card')!
    await click($('.editor-add-key-button')!)
    await click([...card.querySelectorAll<HTMLElement>('.key-palette-kind label')].find(item => item.textContent?.trim() === 'Set')!)
    const legends = () => card.querySelector<HTMLInputElement>('.key-set-legends input')
    const detail = () => card.querySelector('.key-set-detail')?.textContent
    expect(legends()).toBeNull()
    await click(button('Place Numpad'))
    expect($('.phone-placement-banner')?.textContent).toContain('Placing Numpad (17 keys) · Esc to cancel')
    expect(card.querySelector('.key-set-steppers')).toBeNull()
    expect(legends()!.checked).toBe(true)
    await click(legends()!)
    // Escape on the canvas ends the placement; the numpad's settings stay.
    await click(button('Cancel placement'))
    expect(button('Place Numpad').getAttribute('aria-pressed')).toBe('false')
    expect(button('Place Numpad').hasAttribute('data-current')).toBe(true)
    expect(detail()).toBe('DSA / MX / 17 keys / 4 × 5u (76.2 × 95.3mm)')
    await click(button('Place Arrows'))
    expect(legends()!.checked).toBe(false)
    expect(detail()).toContain('4 keys / 3 × 2u')
  })

  it('opens the add-key card by itself for a document with no keys', async () => {
    await mount({ selectedKeyIds: [] }, { layout: createDefaultLayout({ name: 'Empty' }) })
    expect($('.editor-add-key-button')?.getAttribute('aria-expanded')).toBe('true')
  })

  it('applies resize and rotation from the fine controls card, as on a phone', async () => {
    await mount({ selectedKeyIds: ['a'], activeKeyId: 'a' })
    const fine = button('Fine controls')
    expect(fine.closest('.hud-fine-toggle-card')).not.toBeNull()
    expect(fine.getAttribute('aria-pressed')).toBe('false')
    await click(fine)
    expect(fine.getAttribute('aria-pressed')).toBe('true')
    await enter($<HTMLInputElement>('[aria-label="Width in u"]')!, '1.5')
    await click(button('Apply'))
    expect(current.keys[0].shape.primary.width).toBe(1.5)
    await click(button('Rotate'))
    await enter($<HTMLInputElement>('[aria-label="Rotate by degrees"]')!, '90')
    await click(button('Apply'))
    expect(current.keys[0].rotation).toBe(90)
  })

  it('keeps zoom limits and Fit on the viewport state', async () => {
    await mount()
    const svg = $('.editor-viewport-svg')!
    for (let index = 0; index < 40 && !button('Zoom in').disabled; index += 1) await click(button('Zoom in'))
    expect(Number(svg.dataset.viewportPixelsPerU)).toBeCloseTo(VIEWPORT_TOKENS.maxPixelsPerU)
    expect(button('Zoom in').disabled).toBe(true)
    for (let index = 0; index < 60 && !button('Zoom out').disabled; index += 1) await click(button('Zoom out'))
    expect(Number(svg.dataset.viewportPixelsPerU)).toBeCloseTo(VIEWPORT_TOKENS.minPixelsPerU)
    await click(button('Fit layout'))
    expect(Number(svg.dataset.viewportPixelsPerU)).toBeGreaterThan(VIEWPORT_TOKENS.minPixelsPerU)
  })

  it('shows messages in the toast at the top centre', async () => {
    await mount({ selectedKeyIds: ['a'], activeKeyId: 'a' })
    await click(button('Copy keys'))
    const toasts = [...host.querySelectorAll<HTMLElement>('.phone-canvas-top .message-toast')]
    expect(toasts.some(toast => !toast.hidden && toast.textContent!.length > 0)).toBe(true)
    expect($('.hud-feedback')).toBeNull()
    expect($('.io-notification')).toBeNull()
  })

  it('makes the canvas, the card and the navigation actions inert while a dialog is open', async () => {
    Object.assign(HTMLDialogElement.prototype, { showModal: function(this: HTMLDialogElement) { this.open = true } })
    await mount({ selectedKeyIds: ['a'], activeKeyId: 'a' }, { inNav: true })
    await click(button('File'))
    await click(button('Import…'))
    expect(host.querySelector('dialog')?.open).toBe(true)
    expect($('.editor-desk-canvas')!.hasAttribute('inert')).toBe(true)
    expect($('.editor-detail-card')!.hasAttribute('inert')).toBe(true)
    expect(nav.querySelector('.playground-nav-actions')!.hasAttribute('inert')).toBe(true)
    expect(nav.querySelector('.playground-nav-about')!.hasAttribute('inert')).toBe(true)
  })

  it('shows the actions above the canvas when there is no site navigation (a showcase)', async () => {
    await mount()
    const bar = $('.editor-desk-bar')!
    expect([...bar.querySelectorAll(':scope > .nav-popover > button, :scope > button')].map(item => item.getAttribute('aria-label')))
      .toEqual(['File', 'Controls', 'Undo', 'Redo', 'Paste'])
    expect($('.editor-viewport-page')).toBeNull()
  })
})

describe('PC name bubbles', () => {
  const bubble = () => document.querySelector<HTMLElement>('.icon-tooltip')
  const hover = (target: Element) => act(async () => {
    target.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }))
  })
  const focusVisible = (target: HTMLElement) => act(async () => {
    vi.spyOn(target, 'matches').mockImplementation(selector => selector === ':focus-visible' || Element.prototype.matches.call(target, selector))
    target.focus()
  })

  it.each([
    ['the navigation', 'Undo'],
    ['the toolbar', 'Multi-select'],
    ['the detail card', 'Delete keys'],
    ['the detail card', 'Duplicate keys'],
    ['the detail card', 'Copy keys'],
  ])('shows the name of an icon button in %s on hover and keyboard focus, and hides it on Escape', async (_, name) => {
    await mount({ selectedKeyIds: ['a'], activeKeyId: 'a' }, { inNav: true })
    if (name === 'Undo') await click(button('Duplicate keys'))
    const target = button(name)
    await hover(target)
    expect(bubble()?.textContent).toBe(name)
    await escape()
    expect(bubble()).toBeNull()
    // Focus that Escape itself moves back gets no name; this is a new focus, a moment later.
    await act(() => new Promise(resolve => setTimeout(resolve)))
    await focusVisible(target)
    expect(bubble()?.textContent).toBe(name)
    await escape()
    expect(bubble()).toBeNull()
  })

  it('shows no name on the button that Escape moves focus back to', async () => {
    await mount({ selectedKeyIds: ['a'], activeKeyId: 'a' }, { inNav: true })
    const toggle = button('Fine controls')
    await click(toggle)
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    // Focus sits elsewhere; Escape closes the panel and moves focus back to its toggle.
    act(() => (document.activeElement as HTMLElement | null)?.blur())
    vi.spyOn(toggle, 'matches').mockImplementation(selector => selector === ':focus-visible' || Element.prototype.matches.call(toggle, selector))
    await escape()
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    expect(document.activeElement).toBe(toggle)
    expect(bubble()).toBeNull()
  })

  it('shows no name on an open button: About and File', async () => {
    await mount({ selectedKeyIds: ['a'], activeKeyId: 'a' }, { inNav: true })
    for (const name of ['About this page', 'File']) {
      const target = button(name)
      await click(target)
      expect(target.getAttribute('aria-expanded')).toBe('true')
      await hover(target)
      expect(bubble(), name).toBeNull()
      await escape()
    }
  })

  it('names the text buttons of the navigation only while their text is collapsed', async () => {
    await mount({ selectedKeyIds: [] }, { inNav: true })
    const file = button('File')
    // jsdom draws nothing, so the collapsible label counts as collapsed here.
    await hover(file)
    expect(bubble()?.textContent).toBe('File')
    await escape()
    vi.spyOn(file.querySelector('[data-collapsible-label]')!, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
    await hover(file)
    expect(bubble()).toBeNull()
  })

  it('names a link only when its text is collapsed (GitHub in a narrow navigation)', async () => {
    await mount({ selectedKeyIds: [] }, { inNav: true })
    nav.insertAdjacentHTML('beforeend', '<a id="gh" href="https://example.com" aria-label="GitHub"><span data-collapsible-label>GitHub</span></a><a id="plain" href="/" aria-label="Plain"></a>')
    await hover(nav.querySelector('#gh')!)
    expect(bubble()?.textContent).toBe('GitHub')
    await escape()
    await hover(nav.querySelector('#plain')!)
    expect(bubble()).toBeNull()
  })

  it('shows one bubble even with two editors on the page', async () => {
    await act(async () => root.render(<><EditorViewport layout={fixture()} showInspector /><EditorViewport layout={fixture()} showInspector /></>))
    await hover(all().filter(item => item.getAttribute('aria-label') === 'Zoom in')[1])
    expect(document.querySelectorAll('.icon-tooltip')).toHaveLength(1)
  })
})
