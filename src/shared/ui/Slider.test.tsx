// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Slider } from './Slider'
import { mixedStartValue } from './mixedValues'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

function render(props: Partial<Parameters<typeof Slider>[0]> = {}) {
  const calls = { input: [] as number[], commit: [] as number[], cancel: 0 }
  act(() => root.render(<Slider label="Rotation" min={-180} max={180} step={1} value={0} origin={0}
    valueText={value => value === undefined ? 'Mixed values' : `${value}°`} onInput={value => calls.input.push(value)}
    onCommit={value => calls.commit.push(value)} onCancel={() => { calls.cancel++ }} {...props} />))
  return calls
}
const input = () => host.querySelector<HTMLInputElement>('input')!
const setValue = (value: number) => Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input(), String(value))
/** What the browser sends as the thumb moves: the new value, then an input event. */
const move = (value: number) => act(() => { setValue(value); input().dispatchEvent(new Event('input', { bubbles: true })) })
/** What the browser sends when a drag ends or a key moves the slider. */
const change = () => act(() => { input().dispatchEvent(new Event('change', { bubbles: true })) })
const thumb = () => host.querySelector<HTMLElement>('.slider')!.style.getPropertyValue('--slider-thumb')

describe('the slider', () => {
  it('takes input through a native range input with its range, step and the value said with its unit', () => {
    render({ value: -15 })
    expect(input().type).toBe('range')
    expect(input().min).toBe('-180')
    expect(input().max).toBe('180')
    expect(input().step).toBe('1')
    expect(input().value).toBe('-15')
    expect(input().getAttribute('aria-label')).toBe('Rotation')
    expect(input().getAttribute('aria-valuetext')).toBe('-15°')
    expect(host.querySelectorAll('[role="slider"]')).toHaveLength(0)
  })

  it('shows each input at once and commits once on change, as a drag or a key press ends', () => {
    const calls = render()
    move(90)
    move(135)
    expect(calls.input).toEqual([90, 135])
    expect(calls.commit).toEqual([])
    expect(input().getAttribute('aria-valuetext')).toBe('135°')
    expect(thumb()).toBe('87.5%')
    change()
    expect(calls.commit).toEqual([135])
    expect(calls.input).toEqual([90, 135])
  })

  it('cancels a drag on Escape or a lost pointer, committing nothing', () => {
    const calls = render()
    act(() => { input().dispatchEvent(new Event('pointerdown', { bubbles: true })) })
    move(90)
    act(() => { input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    change()
    act(() => { input().dispatchEvent(new Event('pointerdown', { bubbles: true })) })
    move(-90)
    act(() => { input().dispatchEvent(new Event('pointercancel', { bubbles: true })) })
    change()
    expect(calls.commit).toEqual([])
    expect(calls.cancel).toBe(2)
    expect(input().getAttribute('aria-valuetext')).toBe('0°')
  })

  it('colours the line from the origin to the thumb', () => {
    render({ value: -90 })
    const style = host.querySelector<HTMLElement>('.slider')!.style
    expect(style.getPropertyValue('--slider-from')).toBe('25%')
    expect(style.getPropertyValue('--slider-to')).toBe('50%')
    expect(host.querySelector('.slider-fill')).not.toBeNull()
  })

  it('draws an unset value hollow, with no colour on the line, and marks each step', () => {
    const calls = render({ min: 1, max: 9, value: 3, origin: undefined, inherited: true, ticks: true })
    expect(host.querySelector('.slider')!.classList.contains('slider-inherited')).toBe(true)
    expect(host.querySelector('.slider-fill')).toBeNull()
    expect(host.querySelectorAll('.slider-ticks i')).toHaveLength(9)
    // The value it shows counts as a choice once it is committed.
    move(3)
    change()
    expect(calls.commit).toEqual([3])
  })

  it('keeps a value off the steps, in the drawn thumb and what is said, until it is moved', () => {
    const calls = render({ min: 1, max: 9, value: 3.5, origin: undefined, valueText: value => String(value) })
    expect(thumb()).toBe('31.25%')
    expect(input().getAttribute('aria-valuetext')).toBe('3.5')
    expect(calls.commit).toEqual([])
    move(5)
    change()
    expect(calls.commit).toEqual([5])
  })

  it('draws several values as dots, with no thumb or colour, and starts from the most common', () => {
    const calls = render({ min: 1, max: 9, value: 1, origin: undefined, mixed: [5, 3, 5, 3, 7] })
    expect(host.querySelector('.slider-thumb')).toBeNull()
    expect(host.querySelector('.slider-fill')).toBeNull()
    expect(host.querySelectorAll('.slider-dots i')).toHaveLength(3)
    expect(input().getAttribute('aria-valuetext')).toBe('Mixed values')
    expect(input().value).toBe('3')
    move(4)
    expect(host.querySelector('.slider-thumb')).not.toBeNull()
    change()
    expect(calls.commit).toEqual([4])
  })

  it('starts several values from the most common one, the smaller on a tie', () => {
    expect(mixedStartValue([5, 3, 5])).toBe(5)
    expect(mixedStartValue([5, 3, 3, 5])).toBe(3)
    expect(mixedStartValue(['mx', 'alps', 'alps'])).toBe('alps')
  })
})
