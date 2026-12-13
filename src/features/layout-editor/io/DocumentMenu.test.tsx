// @vitest-environment jsdom
import { act, createRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { appI18n } from '../../../shared/i18n/i18n'
import { DocumentMenu } from './DocumentMenu'

let host: HTMLDivElement, root: Root
const choose = vi.fn()
const triggerRef = createRef<HTMLButtonElement>()
function trigger() { return host.querySelector<HTMLButtonElement>('.document-menu-trigger')! }
function panel() { return host.querySelector<HTMLElement>('.document-menu-panel')! }
async function click(element: HTMLElement) { await act(async () => element.click()) }
async function render(disabled = false) { await act(async () => root.render(<><DocumentMenu disabled={disabled} triggerRef={triggerRef} onChoose={choose} /><button id="outside">Outside</button><svg id="canvas" /></>)) }
beforeEach(async () => {
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  choose.mockReset()
  await act(async () => appI18n.changeLanguage('en'))
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals() })

it('shows "File ▾" and discloses the four file actions, closing after a choice', async () => {
  await render()
  expect(trigger().textContent).toBe('File')
  expect(trigger().getAttribute('aria-label')).toBe('File')
  expect(trigger().getAttribute('aria-expanded')).toBe('false')
  expect(trigger().getAttribute('aria-controls')).toBe(panel().id)
  expect(trigger().querySelector('[data-collapsible-label]')?.textContent).toBe('File')
  expect(panel().hidden).toBe(true)
  await click(trigger())
  expect(trigger().getAttribute('aria-expanded')).toBe('true')
  expect(Array.from(panel().querySelectorAll('button'), button => button.textContent)).toEqual(['New', 'New from template…', 'Import…', 'Export…'])
  expect(document.activeElement).toBe(panel().querySelector('button'))
  await click(panel().querySelectorAll('button')[1])
  expect(choose).toHaveBeenCalledExactlyOnceWith('template')
  expect(panel().hidden).toBe(true)
  await click(trigger()); await click(trigger())
  expect(panel().hidden).toBe(true)
})

it('closes on Escape, focus exit and outside pointerdown without consuming the outside event', async () => {
  await render(); await click(trigger())
  await act(async () => panel().querySelector('button')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })))
  expect(panel().hidden).toBe(true)
  expect(document.activeElement).toBe(trigger())
  await click(trigger())
  const outside = host.querySelector<HTMLButtonElement>('#outside')!
  await act(async () => { panel().querySelector('button')!.focus(); outside.focus() })
  expect(panel().hidden).toBe(true)
  await click(trigger())
  const reached = vi.fn()
  const canvas = host.querySelector<SVGSVGElement>('#canvas')!
  canvas.addEventListener('pointerdown', reached)
  const event = new Event('pointerdown', { bubbles: true, cancelable: true })
  await act(async () => canvas.dispatchEvent(event))
  expect(reached).toHaveBeenCalledOnce()
  expect(event.defaultPrevented).toBe(false)
  expect(panel().hidden).toBe(true)
})

it('disables busy actions and localizes without changing disclosure state', async () => {
  await render(); await click(trigger())
  await act(async () => appI18n.changeLanguage('ja'))
  expect(trigger().getAttribute('aria-label')).toBe('ファイル')
  expect(trigger().getAttribute('aria-expanded')).toBe('true')
  await render(true)
  expect(trigger().disabled).toBe(true)
  expect(panel().hidden).toBe(true)
  await click(trigger())
  expect(choose).not.toHaveBeenCalled()
})
