// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Slider } from './Slider'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  // The track spans client x 0–200.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    { left: 0, right: 200, top: 0, bottom: 4, width: 200, height: 4, x: 0, y: 0, toJSON: () => ({}) })
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.restoreAllMocks()
})

function render(props: Partial<Parameters<typeof Slider>[0]> = {}) {
  const calls = { input: [] as number[], commit: [] as number[], cancel: 0 }
  act(() => root.render(<Slider label="Rotation" min={-180} max={180} step={1} pageStep={15} value={0} origin={0}
    valueText={value => `${value}°`} onInput={value => calls.input.push(value)} onCommit={value => calls.commit.push(value)}
    onCancel={() => { calls.cancel++ }} {...props} />))
  return calls
}
const slider = () => host.querySelector<HTMLElement>('[role="slider"]')!
const key = (name: string) => act(() => { slider().dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true })) })
const pointer = (type: string, clientX: number) => act(() => {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.assign(event, { pointerId: 4, button: 0, clientX, clientY: 2 })
  slider().dispatchEvent(event)
})

describe('the slider', () => {
  it('is a slider with its range, value and the value said with its unit', () => {
    render({ value: -15 })
    expect(slider().tabIndex).toBe(0)
    expect(slider().getAttribute('aria-label')).toBe('Rotation')
    expect(slider().getAttribute('aria-valuemin')).toBe('-180')
    expect(slider().getAttribute('aria-valuemax')).toBe('180')
    expect(slider().getAttribute('aria-valuenow')).toBe('-15')
    expect(slider().getAttribute('aria-valuetext')).toBe('-15°')
  })

  it('moves one step with the arrow keys, more with Page Up / Down, and to the ends with Home / End', () => {
    const calls = render({ value: 10 })
    key('ArrowRight')
    key('ArrowDown')
    key('PageUp')
    key('PageDown')
    key('Home')
    key('End')
    expect(calls.commit).toEqual([11, 9, 25, -5, -180, 180])
    expect(calls.input).toEqual([])
  })

  it('shows a drag at once and commits it once, when the pointer lifts', () => {
    const calls = render()
    pointer('pointerdown', 100)
    pointer('pointermove', 150)
    pointer('pointermove', 175)
    expect(slider().getAttribute('aria-valuenow')).toBe('135')
    expect(calls.input).toEqual([0, 90, 135])
    expect(calls.commit).toEqual([])
    pointer('pointerup', 175)
    expect(calls.commit).toEqual([135])
  })

  it('cancels a drag on Escape or a lost pointer, committing nothing', () => {
    const calls = render()
    pointer('pointerdown', 150)
    key('Escape')
    pointer('pointerup', 150)
    pointer('pointerdown', 50)
    pointer('pointercancel', 50)
    expect(calls.commit).toEqual([])
    expect(calls.cancel).toBe(2)
    expect(slider().getAttribute('aria-valuenow')).toBe('0')
  })

  it('colours the line from the origin to the thumb', () => {
    render({ value: -90 })
    expect(slider().style.getPropertyValue('--slider-from')).toBe('25%')
    expect(slider().style.getPropertyValue('--slider-to')).toBe('50%')
    expect(host.querySelector('.slider-fill')).not.toBeNull()
  })

  it('draws an unset value hollow, with no colour on the line, and marks each step', () => {
    const calls = render({ min: 1, max: 9, value: 3, origin: undefined, inherited: true, ticks: true, valueText: value => `Built-in (${value})` })
    expect(slider().classList.contains('slider-inherited')).toBe(true)
    expect(host.querySelector('.slider-fill')).toBeNull()
    expect(host.querySelectorAll('.slider-ticks i')).toHaveLength(9)
    // Even the value it shows counts as a choice once moved to.
    key('ArrowRight')
    expect(calls.commit).toEqual([4])
  })

  it('keeps a value off the steps until it is moved, then lands on the nearest step that way', () => {
    const calls = render({ min: 1, max: 9, value: 3.5, origin: undefined })
    expect(slider().getAttribute('aria-valuenow')).toBe('3.5')
    expect(calls.commit).toEqual([])
    key('ArrowRight')
    key('ArrowLeft')
    expect(calls.commit).toEqual([4, 3])
  })
})
