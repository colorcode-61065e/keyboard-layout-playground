// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FloatingSheet } from './FloatingSheet'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root.render(<FloatingSheet open title="Settings" closeLabel="Close" onClose={() => {}}>
    <fieldset>
      <label><input type="radio" name="font" value="a" defaultChecked /><span className="name-a">Font A</span></label>
      <label><input type="radio" name="font" value="b" /><span className="name-b">Font B</span></label>
    </fieldset>
    <label><input type="checkbox" className="grid" /><span className="grid-text">Show grid</span></label>
  </FloatingSheet>))
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const $ = <T extends Element = HTMLElement>(selector: string) => host.querySelector<T>(selector)!
/** A tap: its press, then the click the browser sends with it (detail 1). */
const tap = (target: Element, pressed = true) => act(() => {
  if (pressed) target.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }))
})
const radio = (value: string) => $<HTMLInputElement>(`input[value="${value}"]`)

describe('clicks inside a floating sheet', () => {
  it('lets a tap on a label switch its radio button or checkbox', () => {
    tap($('.name-b'))
    expect(radio('b').checked).toBe(true)
    expect(radio('a').checked).toBe(false)
    tap($('.grid-text'))
    expect($<HTMLInputElement>('.grid').checked).toBe(true)
    tap($('.grid-text'))
    expect($<HTMLInputElement>('.grid').checked).toBe(false)
  })

  it('still lets a tap on the control itself through', () => {
    tap(radio('b'))
    expect(radio('b').checked).toBe(true)
  })

  it('ignores the tap that opened the sheet, on a label as on its control', () => {
    tap($('.name-b'), false)
    expect(radio('b').checked).toBe(false)
    tap($('.grid-text'), false)
    expect($<HTMLInputElement>('.grid').checked).toBe(false)
    tap(radio('b'), false)
    expect(radio('b').checked).toBe(false)
  })

  it('does not pass a later stray click to a control a label once pointed at', () => {
    tap($('.name-b'))
    tap(radio('a'), false)
    expect(radio('b').checked).toBe(true)
  })
})

describe('a sheet of text only', () => {
  it('lets the keyboard reach its scrolling body, named by the title, and keeps a sheet with controls as it is', () => {
    expect($('.floating-sheet-body').hasAttribute('tabindex')).toBe(false)
    act(() => root.render(<FloatingSheet open title="Controls" closeLabel="Close" onClose={() => {}} textOnly>
      <p>Drag a key to move it.</p></FloatingSheet>))
    const body = $('.floating-sheet-body')
    expect(body.tabIndex).toBe(0)
    expect(body.getAttribute('role')).toBe('region')
    expect(document.getElementById(body.getAttribute('aria-labelledby')!)?.textContent).toBe('Controls')
  })
})
