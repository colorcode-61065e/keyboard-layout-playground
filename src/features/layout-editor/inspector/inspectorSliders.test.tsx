// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { KeyboardLayout } from '../../../core/model/layout'
import { appI18n } from '../../../shared/i18n/i18n'
import { EditorViewport } from '../viewport/EditorViewport'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
let root: Root
let current: KeyboardLayout
const fixture = (rotation = 0) => {
  const layout = createDefaultLayout({ name: 'Sliders' })
  layout.keys = [{ ...createDefaultKey({ id: 'a', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } }), rotation }]
  layout.keys[0].legend.text.center = 'A'
  return layout
}
beforeEach(async () => {
  await appI18n.changeLanguage('en')
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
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

const render = (layout: KeyboardLayout) => {
  current = layout
  act(() => root.render(<EditorViewport layout={layout} showInspector showMoveStatus
    initialSelection={{ selectedKeyIds: ['a'], activeKeyId: 'a' }} onLayoutChange={next => { current = next }} />))
}
const button = (label: string) => [...host.querySelectorAll<HTMLButtonElement>('button')]
  .find(item => item.getAttribute('aria-label') === label || item.textContent?.trim() === label)!
const click = (target: Element) => act(() => { target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })) })
const slider = (label: string) => host.querySelector<HTMLInputElement>(`input[type="range"][aria-label="${label}"]`)!
const drawn = (label: string) => slider(label).closest<HTMLElement>('.slider')!
/** The browser moving the thumb: the new value, then an input event. */
const move = (label: string, value: number) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(slider(label), String(value))
  slider(label).dispatchEvent(new Event('input', { bubbles: true }))
})
/** A drag ending, or a key press: the change event. */
const change = (label: string) => act(() => { slider(label).dispatchEvent(new Event('change', { bubbles: true })) })
const history = () => host.querySelector('[aria-label="Move status"]')!.textContent!
const keyTransform = () => host.querySelector('g[data-key-id="a"]')!.getAttribute('transform')!

describe('inspector sliders', () => {
  it('shows a rotation drag on the canvas at once, then makes it one change that one Undo reverts', () => {
    render(fixture())
    click(button('Open Rotation'))
    move('Rotation', 20)
    move('Rotation', 45)
    // The canvas follows each position; the document and History do not yet.
    expect(keyTransform()).toContain('rotate(45)')
    expect(current.keys[0].rotation).toBe(0)
    expect(history()).toContain('History: 0 undo')
    change('Rotation')
    expect(current.keys[0].rotation).toBe(45)
    expect(history()).toContain('History: 1 undo')
    click(button('Undo'))
    expect(current.keys[0].rotation).toBe(0)
    expect(keyTransform()).toContain('rotate(0)')
    expect(history()).toContain('History: 0 undo')
  })

  it('shows a rotation from -180° to 180° and keeps storing it from 0° to 360°', () => {
    render(fixture(345))
    click(button('Open Rotation'))
    expect(slider('Rotation').value).toBe('-15')
    expect(slider('Rotation').getAttribute('aria-valuetext')).toBe('-15°')
    expect(host.querySelector<HTMLInputElement>('input[aria-label="Rotation"]')!.value).toBe('-15')
    // A key press: the browser steps the value, then sends input and change.
    move('Rotation', -16)
    change('Rotation')
    expect(current.keys[0].rotation).toBe(344)
  })

  it('sets a legend size by sliding from the inherited value, and unsets it from the heading row', () => {
    const layout = fixture()
    layout.keys[0].legend.defaultSize = undefined
    render(layout)
    click(button('Open Legend'))
    const size = slider('Position legend size')
    // Unset: a hollow thumb at the size that applies, the default's built-in 3.
    expect(drawn('Position legend size').classList.contains('slider-inherited')).toBe(true)
    expect(size.value).toBe('3')
    const shown = size.closest('.legend-size-field')!.querySelector<HTMLElement>('.inspector-slider-value')!
    expect(shown.textContent).toBe('Use default (3)')
    expect(shown.dataset.inherited).toBe('true')
    // The ends of the scale under the slider.
    expect(size.closest('.legend-size-field')!.querySelector('.inspector-slider-scale')!.textContent).toBe('19')
    expect(slider('Default legend size').closest('.legend-size-field')!.querySelector('.inspector-slider-value')!.textContent).toBe('Built-in (3)')
    move('Position legend size', 7)
    change('Position legend size')
    expect(current.keys[0].legend.sizes.center).toBe(7)
    expect(history()).toContain('History: 1 undo')
    const unset = button('Use default')
    expect(unset.closest('.inspector-slider-heading')).not.toBeNull()
    click(unset)
    expect(current.keys[0].legend.sizes.center).toBeUndefined()
  })

  it('shows the key default size as the one a position without its own uses', () => {
    const layout = fixture()
    layout.keys[0].legend.defaultSize = 5
    render(layout)
    click(button('Open Legend'))
    expect(slider('Position legend size').value).toBe('5')
    expect(slider('Position legend size').closest('.legend-size-field')!.querySelector('.inspector-slider-value')!.textContent).toBe('Use default (5)')
    expect(drawn('Default legend size').classList.contains('slider-inherited')).toBe(false)
  })

  it('keeps an imported size off the steps until the slider is moved', () => {
    const layout = fixture()
    layout.keys[0].legend.defaultSize = 3.5
    render(layout)
    click(button('Open Legend'))
    const field = slider('Default legend size').closest('.legend-size-field')!
    expect(field.querySelector('.inspector-slider-value')!.textContent).toBe('3.5')
    expect(current.keys[0].legend.defaultSize).toBe(3.5)
    expect(button('Use built-in').closest('.inspector-slider-heading')).not.toBeNull()
  })
})
