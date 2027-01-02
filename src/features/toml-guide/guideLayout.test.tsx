// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appI18n } from '../../shared/i18n/i18n'
import { TomlGuidePage } from './TomlGuidePage'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
let root: Root
let phone = false
const SECTIONS = ['purpose', 'toml', 'minimal', 'units', 'rows', 'columns', 'offset', 'rotation', 'legend', 'defaults', 'encoder', 'trackball', 'board', 'playground', 'issues']

beforeEach(async () => {
  await appI18n.changeLanguage('en')
  phone = false
  window.localStorage.clear()
  vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: phone && media === '(max-width: 900px)',
    addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const render = (onPhone = false) => {
  phone = onPhone
  act(() => root.render(<TomlGuidePage />))
}
const $ = <T extends Element = HTMLElement>(selector: string) => host.querySelector<T>(selector)
const button = (label: string) => [...host.querySelectorAll<HTMLButtonElement>('button')].find(item => item.getAttribute('aria-label') === label)!
const click = (target: Element) => act(() => { target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })) })
/** Places each section's top as given (in client px) and scrolls, then waits for the measuring frame. */
async function scrollTo(tops: Record<string, number>) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const top = tops[this.id] ?? (this.classList.contains('toml-guide-top-bar') ? 0 : 10_000)
    const bottom = this.classList.contains('toml-guide-top-bar') ? 64 : top + 400
    return { top, bottom, left: 0, right: 390, x: 0, y: top, width: 390, height: bottom - top, toJSON: () => ({}) }
  })
  await act(async () => {
    window.dispatchEvent(new Event('scroll'))
    await new Promise(resolve => setTimeout(resolve, 40))
  })
}
const currentEntries = () => [...host.querySelectorAll('a[aria-current="location"]')].map(link => link.getAttribute('href'))

describe('the guide, in cards', () => {
  it('puts the brand, title, lead, the main button and the KLE switch in one header card', () => {
    render()
    const header = $('.toml-guide-header')!
    expect(header.querySelector('.toml-guide-brand a')?.getAttribute('href')).toBe('https://x.com/CC_61065E')
    expect(header.querySelector('h1')).not.toBeNull()
    expect(header.querySelector('.toml-guide-sandbox-link svg')).not.toBeNull()
    expect(header.querySelector('input[type="checkbox"]')).not.toBeNull()
    expect($('main')?.hasAttribute('data-icon-tooltips')).toBe(true)
  })

  it('lists the fifteen sections in the contents card and marks the one being read', async () => {
    render()
    expect(host.querySelectorAll('nav .toml-guide-contents-list a')).toHaveLength(15)
    await scrollTo({})
    expect(currentEntries()).toEqual([])
    // A quarter of the way down a 768px window is 192px: rows has passed it, columns not yet.
    window.innerHeight = 768
    await scrollTo(Object.fromEntries(SECTIONS.map((id, index) => [id, -2000 + index * 450])))
    expect(currentEntries()).toEqual(['#rows'])
  })

  it('draws each example on the dot grid', () => {
    render()
    expect($('.toml-guide-example svg.toml-guide-preview [data-layer="grid"]')?.getAttribute('data-grid-style')).toBe('dots')
  })
})

describe('the guide on a phone', () => {
  it('has the shared top bar with the menu, the page name and a contents button, and hides the site navigation', () => {
    render(true)
    expect($('.toml-guide-phone .toml-guide-top-bar .mobile-top-bar-title')?.textContent).toBe('TOML Guide')
    click(button('Menu'))
    const menu = $('.mobile-menu-card')!
    expect(menu.querySelector('[aria-current="page"]')?.textContent).toBe('TOML Guide')
    expect(menu.querySelector('.app-language-select')).not.toBeNull()
    expect(button('Contents').getAttribute('aria-expanded')).toBe('false')
  })

  it('puts Copy beside the code caption and the two open links on a row of their own', () => {
    render(true)
    const header = $('.toml-guide-snippet-header')!
    expect([...header.querySelectorAll('.toml-guide-snippet-copy button')].map(item => item.textContent)).toEqual(['Copy'])
    expect([...header.querySelectorAll('.toml-guide-snippet-open a')].map(item => item.textContent)).toEqual(['Open in Editor', 'Open in Playground'])
  })

  it('starts the contents card closed, with the number of sections', () => {
    render(true)
    const card = $('.toml-guide-contents-collapsible details')!
    expect(card.hasAttribute('open')).toBe(false)
    expect(card.querySelector('summary .toml-guide-contents-count')?.textContent).toBe('15 sections')
  })

  it('opens the same contents in a sheet from the top bar, marks the section being read, and closes on a choice', async () => {
    render(true)
    window.innerHeight = 844
    await scrollTo(Object.fromEntries(SECTIONS.map((id, index) => [id, -1000 + index * 500])))
    click(button('Contents'))
    const sheet = $('.toml-guide-contents-sheet')!
    expect(sheet.hidden).toBe(false)
    expect(button('Contents').getAttribute('aria-expanded')).toBe('true')
    // The bar ends at 64px; a quarter of 844px below it is 275px: units (at 500) has not passed it, minimal (0) has.
    expect(sheet.querySelector('a[aria-current="location"]')?.getAttribute('href')).toBe('#minimal')
    expect(currentEntries()).toEqual(['#minimal', '#minimal'])
    act(() => { sheet.querySelector('a[href="#rows"]')!.dispatchEvent(new Event('pointerdown', { bubbles: true })) })
    click(sheet.querySelector('a[href="#rows"]')!)
    expect(sheet.hidden).toBe(true)
  })

  it('marks the last section once the page is scrolled to its end', async () => {
    render(true)
    window.innerHeight = 844
    vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(5000)
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 5000 - 844 })
    await scrollTo(Object.fromEntries(SECTIONS.map((id, index) => [id, index < 12 ? -3000 + index * 100 : 600])))
    // In the contents card and in the sheet alike.
    expect(currentEntries()).toEqual(['#issues', '#issues'])
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 })
  })
})
