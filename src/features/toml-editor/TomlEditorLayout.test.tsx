// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EditorView } from '@codemirror/view'
import { appI18n } from '../../shared/i18n/i18n'
import { TomlEditorPage } from './TomlEditorPage'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

type Screen = 'phone' | 'stacked' | 'wide'
let screen: Screen
let host: HTMLDivElement
let root: Root
let frame = { width: 600, height: 400 }

beforeEach(async () => {
  Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList
  Range.prototype.getBoundingClientRect ??= () => new DOMRect()
  await appI18n.changeLanguage('en')
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  window.localStorage.clear()
  window.history.replaceState(null, '', '/toml-editor')
  screen = 'wide'
  frame = { width: 600, height: 400 }
  vi.stubGlobal('matchMedia', (media: string) => ({ media,
    matches: (media === '(max-width: 600px)' && screen === 'phone') || (media === '(max-width: 900px)' && screen !== 'wide'),
    addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  // Every measured element reports the same size: enough for the preview frame and the split.
  vi.stubGlobal('ResizeObserver', class {
    readonly callback: ResizeObserverCallback
    constructor(callback: ResizeObserverCallback) { this.callback = callback }
    observe() { this.callback([{ contentRect: frame } as ResizeObserverEntry], this as unknown as ResizeObserver) }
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
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const render = (on: Screen = 'wide') => {
  screen = on
  act(() => root.render(<TomlEditorPage />))
}
const $ = <T extends Element = HTMLElement>(selector: string) => host.querySelector<T>(selector)
const button = (label: string) => [...host.querySelectorAll<HTMLButtonElement>('button')]
  .find(item => item.getAttribute('aria-label') === label || item.textContent?.trim() === label)!
const click = (target: Element) => act(() => { target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })) })
const editor = () => EditorView.findFromDOM($('.cm-editor')!)!
const type = (text: string) => {
  const view = editor()
  act(() => { view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } }) })
  act(() => { vi.advanceTimersByTime(200) })
}
const viewBox = () => $('.toml-editor-artwork')!.getAttribute('viewBox')!.split(' ').map(Number)
const separator = () => $('[role="separator"]')!
const labelOf = (element: Element) => host.querySelector(`#${CSS.escape(element.getAttribute('aria-labelledby')!)}`)?.textContent

describe('TOML Editor, side by side', () => {
  it('puts the title, its About button, the file actions, the guide and Open in Playground in one row', () => {
    render()
    const header = $('.toml-editor-header')!
    expect(header.querySelector('h1')?.textContent).toBe('KLP TOML Editor')
    // The description is no longer on the page: it waits, hidden, in the popover of the title's button.
    expect([...host.querySelectorAll('p')].filter(item => item.textContent?.includes('Write KLP TOML'))
      .every(item => item.closest('[hidden]'))).toBe(true)
    expect([...header.querySelectorAll('.toml-editor-file-actions button')].map(item => item.textContent))
      .toEqual(['Open file', 'Save', 'Reset to sample'])
    expect(header.querySelector('.toml-editor-text-button')?.getAttribute('href')).toBe('/guide')
    expect(header.querySelector('.toml-editor-primary')?.textContent).toBe('Open in Playground')
    expect(host.querySelector('.app-language-select')).toBeNull()
  })

  it('opens the description from the title button, as a popover it controls', () => {
    render()
    const about = button('About this editor')
    const popover = host.querySelector<HTMLElement>(`#${CSS.escape(about.getAttribute('aria-controls')!)}`)!
    expect(about.getAttribute('aria-expanded')).toBe('false')
    expect(popover.hidden).toBe(true)
    click(about)
    expect(about.getAttribute('aria-expanded')).toBe('true')
    expect(popover.hidden).toBe(false)
    expect(popover.textContent).toContain('Write KLP TOML')
    act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect(popover.hidden).toBe(true)
  })

  it('splits the text and the preview with a vertical grip named after the text', () => {
    frame = { width: 1400, height: 800 }
    render()
    expect(separator().getAttribute('aria-orientation')).toBe('vertical')
    expect(labelOf(separator())).toBe('KLP TOML')
    expect(separator().getAttribute('aria-valuenow')).toBe('50')
    act(() => { separator().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })) })
    expect(separator().getAttribute('aria-valuenow')).toBe('48')
    expect(window.localStorage.getItem('indivijewel-box:toml-editor-split-side')).toBe('0.48')
    expect($('.toml-editor-source-header')?.textContent).toBe('KLP TOML')
  })

  it('lists the issues in their own card, each moving the cursor to its line', () => {
    render()
    expect($('.toml-editor-issues .toml-editor-no-issues')?.textContent).toBe('No issues')
    type('version = 1\n\n[[run]]\nstart = [0, 0]\nkeys = ["A", "B"\n')
    const issue = $<HTMLButtonElement>('.toml-editor-issues li[data-severity="error"] button')!
    click(issue)
    const line = Number(/^Line (\d+)/.exec(issue.textContent!)![1])
    expect(editor().state.doc.lineAt(editor().state.selection.main.head).number).toBe(line)
  })

  it('zooms from the buttons around the centre, keeps that zoom as the text changes, and fits again on Fit', () => {
    render()
    const fitted = viewBox()
    const percent = () => Number($('.toml-editor-zoom-row output')?.textContent?.replace('%', ''))
    const before = percent()
    click(button('Zoom in'))
    expect(percent()).toBeCloseTo(before * 1.25, -1)
    const zoomed = viewBox()
    expect(zoomed[2]).toBeCloseTo(fitted[2] / 1.25)
    // The centre stays where it was.
    expect(zoomed[0] + zoomed[2] / 2).toBeCloseTo(fitted[0] + fitted[2] / 2)
    type('version = 1\n\n[[run]]\nstart = [0, 0]\nkeys = ["A"]\n')
    expect(viewBox()).toEqual(zoomed)
    click(button('Fit layout'))
    expect(viewBox()).toEqual([-16 / 64, -40 / 64, 600 / 64, 400 / 64])
  })

  it('fits again whenever the text changes while the zoom is untouched', () => {
    render()
    type('version = 1\n\n[[run]]\nstart = [0, 0]\nkeys = ["A"]\n')
    const one = viewBox()
    type('version = 1\n\n[[run]]\nstart = [0, 0]\nkeys = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"]\n')
    expect(viewBox()[2]).toBeGreaterThan(one[2])
  })

  it('shows a file it cannot read as an error that stays until it is closed', async () => {
    render()
    const input = $<HTMLInputElement>('input[type="file"]')!
    const broken = { text: () => Promise.reject(new Error('unreadable')) } as unknown as File
    Object.defineProperty(input, 'files', { configurable: true, value: [broken] })
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) })
    const toast = $('.message-toast')!
    expect(toast.hidden).toBe(false)
    expect(toast.querySelector('[role="alert"]')?.textContent).toBe('The file could not be read')
    act(() => { vi.advanceTimersByTime(60_000) })
    expect(toast.hidden).toBe(false)
    click(toast.querySelector('.message-toast-close')!)
    expect(toast.hidden).toBe(true)
  })

  it('names its icon buttons on hover, but not the About button while its description is open', async () => {
    render()
    expect($('main')?.hasAttribute('data-icon-tooltips')).toBe(true)
    const hover = (target: Element) => act(() => {
      const event = new Event('pointerover', { bubbles: true })
      Object.assign(event, { pointerType: 'mouse' })
      target.dispatchEvent(event)
    })
    hover(button('Zoom in'))
    expect($('.icon-tooltip')?.textContent).toBe('Zoom in')
    hover(button('About this editor'))
    expect($('.icon-tooltip')?.textContent).toBe('About this editor')
    click(button('About this editor'))
    await act(async () => {})
    expect($('.icon-tooltip')).toBeNull()
  })
})

describe('TOML Editor, 601–900px', () => {
  it('stacks the preview, a horizontal grip and the text, with the issues below', () => {
    render('stacked')
    expect($('.toml-editor-header h1')).not.toBeNull()
    const split = $('.toml-editor-split-stacked')!
    expect([...split.children].map(child => child.getAttribute('role') ?? child.classList[1]))
      .toEqual(['toml-editor-preview', 'separator', 'toml-editor-source'])
    expect(separator().getAttribute('aria-orientation')).toBe('horizontal')
    expect(labelOf(separator())).toBe('Preview')
    expect(separator().getAttribute('aria-valuenow')).toBe('36')
    expect(split.nextElementSibling?.classList.contains('toml-editor-issues')).toBe(true)
  })
})

describe('TOML Editor on a phone', () => {
  it('shows the top bar, the preview, a grip, the text and the bottom row', () => {
    render('phone')
    expect($('.toml-editor-phone')).not.toBeNull()
    expect($('.mobile-top-bar-title')?.textContent).toBe('TOML Editor')
    expect($('h1')?.textContent).toBe('KLP TOML Editor')
    expect($('.toml-editor-header')).toBeNull()
    expect($('.toml-editor-source-header')).toBeNull()
    expect(separator().getAttribute('aria-orientation')).toBe('horizontal')
    expect(labelOf(separator())).toBe('Preview')
    expect([...$('.toml-editor-bottom-row')!.children].map(child => child.textContent)).toEqual(['No issues', 'Open in Playground'])
    // The zoom button opens its card downwards.
    expect($('.zoom-control')?.classList.contains('zoom-control-down')).toBe(true)
    expect($('.zoom-control-button')?.getAttribute('aria-label')).toMatch(/^Zoom \d+%$/)
  })

  it('keeps the file actions in More', () => {
    render('phone')
    click(button('More'))
    expect([...$('.mobile-popup-panel')!.querySelectorAll('button')].map(item => item.textContent))
      .toEqual(['Open file', 'Save', 'Reset to sample'])
    const reset = button('Reset to sample')
    type('version = 1\n')
    click(reset)
    expect(editor().state.doc.toString()).toContain('[[run]]')
  })

  it('has the pages, About this editor and the language in its menu, and opens the description in a sheet', () => {
    render('phone')
    click(button('Menu'))
    const card = $('.mobile-menu-card')!
    expect(card.querySelector('[aria-current="page"]')?.textContent).toBe('TOML Editor')
    expect(card.querySelector('.app-language-select')).not.toBeNull()
    const sections = [...card.querySelectorAll('.mobile-menu-section')]
    expect(sections[1].textContent).toBe('About this editor')
    click(button('About this editor'))
    expect(card.hidden).toBe(true)
    const sheet = $('.toml-editor-about-sheet')!
    expect(sheet.hidden).toBe(false)
    expect(sheet.querySelector('h2')?.textContent).toBe('About this editor')
    expect(sheet.textContent).toContain('Write KLP TOML')
  })

  it('opens the issues in a sheet from the summary, and a line closes it and moves the cursor there', () => {
    render('phone')
    type('version = 1\n\n[[run]]\nstart = [0, 0]\nkeys = ["A", "B"\n')
    const summary = $<HTMLButtonElement>('.toml-editor-issue-summary')!
    expect(summary.dataset.state).toBe('error')
    expect(summary.textContent).toBe('1 error')
    click(summary)
    const sheet = $('.toml-editor-issues-sheet')!
    expect(sheet.hidden).toBe(false)
    expect(summary.getAttribute('aria-expanded')).toBe('true')
    const issue = sheet.querySelector<HTMLButtonElement>('li[data-severity="error"] button')!
    click(issue)
    expect(sheet.hidden).toBe(true)
    const line = Number(/^Line (\d+)/.exec(issue.textContent!)![1])
    expect(editor().state.doc.lineAt(editor().state.selection.main.head).number).toBe(line)
  })

  it('summarises warnings when there is no error', () => {
    render('phone')
    // A key with no switch, and a group that does not exist: two warnings, no error.
    type('version = 1\n[[run]]\nstart = [0, 0]\nkeys = ["A"]\ngroup = "nope"\n')
    const summary = $('.toml-editor-issue-summary')!
    expect(summary.dataset.state).toBe('warning')
    expect(summary.textContent).toBe('2 warnings')
  })
})
