// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { SelectionState } from '../../../core/editor/selectionState'
import { appI18n } from '../../../shared/i18n/i18n'
import { KeyInspector } from './KeyInspector'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const layout = () => {
  const value = createDefaultLayout({ name: 'Accordion' })
  value.keys = [
    createDefaultKey({ id: 'a', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } }),
    createDefaultKey({ id: 'b', position: { x: 1, y: 0 }, primary: { width: 1, height: 1 } }),
  ]
  return value
}
let host: HTMLDivElement
let root: Root
const commit = vi.fn(() => 'committed' as const)
const render = (selection: SelectionState, value = layout()) => act(async () => root.render(<div className="scroller" style={{ overflowY: 'auto' }}>
  <KeyInspector layout={value} selection={selection} issues={[]} interactionActive={false} commit={commit}
    commitDocument={() => 'noop'} setSelection={() => undefined} variant="sheet" /></div>))
const heading = (name: string) => [...host.querySelectorAll<HTMLButtonElement>('.inspector-accordion-heading button')]
  .find(item => item.querySelector('strong')?.textContent === name)!
const expanded = () => [...host.querySelectorAll<HTMLButtonElement>('.inspector-accordion-heading button[aria-expanded="true"]')]
  .map(item => item.querySelector('strong')!.textContent)
/** As a pointer presses a heading: focus moves to it, then it is clicked. */
const press = (name: string) => act(async () => { const target = heading(name); target.focus(); target.click() })

beforeEach(async () => {
  host = document.createElement('div'); document.body.append(host); root = createRoot(host); commit.mockClear()
  await act(async () => { await appI18n.changeLanguage('en') })
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks() })

it('opens Geometry for the first key selected, and one section at a time', async () => {
  await render({ selectedKeyIds: ['a'], activeKeyId: 'a' })
  expect(expanded()).toEqual(['Geometry'])
  await press('Legend')
  expect(expanded()).toEqual(['Legend'])
  // The open heading closes its own section.
  await press('Legend')
  expect(expanded()).toEqual([])
  expect(host.querySelector('[aria-label="Back to selected keys overview"]')).toBeNull()
})

it('keeps the open section while another key is selected', async () => {
  await render({ selectedKeyIds: ['a'], activeKeyId: 'a' })
  await press('Switch')
  await render({ selectedKeyIds: ['b'], activeKeyId: 'b' })
  expect(expanded()).toEqual(['Switch'])
  await render({ selectedKeyIds: [] })
  await render({ selectedKeyIds: ['a'], activeKeyId: 'a' })
  expect(expanded()).toEqual(['Switch'])
})

it('commits a half-typed field when its section is closed from the heading', async () => {
  await render({ selectedKeyIds: ['a'], activeKeyId: 'a' })
  const width = host.querySelector<HTMLInputElement>('input[aria-label="Width (u)"]')!
  await act(async () => {
    width.focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(width, '2')
    width.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await press('Geometry')
  expect(commit).toHaveBeenCalledTimes(1)
  expect(expanded()).toEqual([])
})

it('commits a half-typed field when another section is opened', async () => {
  await render({ selectedKeyIds: ['a'], activeKeyId: 'a' })
  const x = host.querySelector<HTMLInputElement>('input[aria-label="Position X (u)"]')!
  await act(async () => {
    x.focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(x, '3')
    x.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await press('Rotation')
  expect(commit).toHaveBeenCalledTimes(1)
  expect(expanded()).toEqual(['Rotation'])
})

it('scrolls a section that opens to the top of the sheet body, where its heading sticks', async () => {
  await render({ selectedKeyIds: ['a'], activeKeyId: 'a' })
  const scroller = host.querySelector<HTMLElement>('.scroller')!
  scroller.scrollTop = 500
  vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 360, 400))
  const rotation = heading('Rotation').closest<HTMLElement>('.inspector-accordion-item')!
  // 260px below the top of the body as it is scrolled now.
  vi.spyOn(rotation, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 360, 360, 52))
  vi.spyOn(window, 'getComputedStyle').mockImplementation(element => {
    const style = { overflowY: (element as HTMLElement).style?.overflowY ?? 'visible', top: 'auto' } as CSSStyleDeclaration
    if (element === rotation.firstElementChild) return { ...style, top: '40px' } as CSSStyleDeclaration
    return style
  })
  await press('Rotation')
  // 500 + 260 − 40: the heading rests 40px down, under the sticky tabs.
  expect(scroller.scrollTop).toBe(720)
})

it('opens the Settings sections in place, one at a time, with no Back control', async () => {
  await act(async () => root.render(<KeyInspector layout={layout()} selection={{ selectedKeyIds: [] }} issues={[]} interactionActive={false}
    commit={commit} commitDocument={() => 'noop'} setSelection={() => undefined} variant="sheet" initialTab="settings" />))
  expect(expanded()).toEqual([])
  await press('Display')
  expect(expanded()).toEqual(['Display'])
  await press('Snap mode')
  expect(expanded()).toEqual(['Snap mode'])
  expect(host.querySelector('[aria-label="Back to Settings"]')).toBeNull()
})

it('sticks the open heading under the sticky tabs', () => {
  const css = readFileSync('src/features/layout-editor/inspector/inspectorAccordion.css', 'utf8')
  expect(css).toMatch(/\.inspector-accordion-item\[data-open\] > \.inspector-accordion-heading \{[^}]*position: sticky;[^}]*top: var\(--inspector-sticky-top\);/)
  expect(css).toContain('--inspector-sticky-top: 44px')
})

it('draws one-line 48px headings, 8px apart, with the open content right under its heading', () => {
  const css = readFileSync('src/features/layout-editor/inspector/inspectorAccordion.css', 'utf8')
  expect(css).toMatch(/\.inspector-accordion \{[^}]*gap: var\(--ij-space-2\);/)
  expect(css).toMatch(/\.inspector-accordion-heading button \{[^}]*height: 48px;/)
  expect(css).toMatch(/\.key-inspector \.key-inspector-content \.inspector-accordion-heading \{ margin: 0; \}/)
  expect(css).toMatch(/\.inspector-accordion-heading button \.selection-row-summary \{[^}]*text-overflow: ellipsis;[^}]*white-space: nowrap;/)
  expect(css).toContain('.inspector-accordion-panel { padding: var(--ij-space-2) var(--ij-space-3) var(--ij-space-2); }')
  expect(css).toContain('.key-inspector .inspector-accordion-panel .inspector-geometry-box { margin-inline: calc(var(--ij-space-3) * -1); }')
})

it('shares the tab row by the length of the names, never breaking one', () => {
  const css = readFileSync('src/features/layout-editor/phone/phone.css', 'utf8')
  expect(css).toContain('.key-inspector.key-inspector-sheet .inspector-tabs { display: flex; }')
  expect(css).toContain('.key-inspector.key-inspector-sheet .inspector-tabs button { flex: 1 1 auto; padding: 0 var(--ij-space-2); white-space: nowrap; }')
})

it('shows the count of several keys only in the heading chip, not again above the sections', async () => {
  await render({ selectedKeyIds: ['a', 'b'], activeKeyId: 'b' })
  expect(host.querySelector('.inspector-selection-summary')).toBeNull()
})
