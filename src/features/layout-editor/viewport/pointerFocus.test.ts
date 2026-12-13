// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { attachPointerFocusMark, POINTER_FOCUS_ATTRIBUTE } from './pointerFocus'

let detach: () => void = () => {}
afterEach(() => { detach(); document.body.innerHTML = ''; vi.useRealTimers() })

function setup() {
  vi.useFakeTimers()
  document.body.innerHTML = '<button id="before">Before</button><svg tabindex="0"></svg>'
  const svg = document.querySelector('svg')!
  detach = attachPointerFocusMark(svg)
  const press = () => { svg.dispatchEvent(new Event('pointerdown', { bubbles: true })); svg.focus() }
  const release = () => { svg.dispatchEvent(new Event('pointerup', { bubbles: true })); vi.runAllTimers() }
  return { svg, before: document.querySelector<HTMLButtonElement>('#before')!, press, release }
}
const marked = (svg: SVGSVGElement) => svg.hasAttribute(POINTER_FOCUS_ATTRIBUTE)

it('hides the ring for focus from a press and shows it again for keyboard focus', () => {
  const { svg, before, press, release } = setup()
  press(); release()
  expect(marked(svg)).toBe(true)
  before.focus()
  expect(marked(svg)).toBe(false)
  // Tab back right after: no press is down.
  svg.focus()
  expect(marked(svg)).toBe(false)
})

it('hides the ring when the canvas, focused from the keyboard, is then pressed', () => {
  const { svg, release } = setup()
  svg.focus()
  expect(marked(svg)).toBe(false)
  svg.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  release()
  expect(marked(svg)).toBe(true)
})
