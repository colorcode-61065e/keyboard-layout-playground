// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { afterFirstPaint, FIRST_PAINT_FALLBACK_MS } from './afterFirstPaint'

type Callback = (list: { getEntries: () => { name: string }[] }) => void
let callbacks: Callback[] = []
let observed: unknown[] = []
const original = globalThis.PerformanceObserver

beforeEach(() => {
  vi.useFakeTimers()
  callbacks = []
  observed = []
  globalThis.PerformanceObserver = class {
    constructor(callback: Callback) { callbacks.push(callback) }
    observe(options: unknown) { observed.push(options) }
    disconnect() {}
  } as unknown as typeof PerformanceObserver
})
afterEach(() => {
  vi.useRealTimers()
  globalThis.PerformanceObserver = original
})
const paint = (name: string) => { for (const callback of callbacks) callback({ getEntries: () => [{ name }] }) }

it('loads once, just after the first contentful paint, and not again on the fallback', () => {
  const load = vi.fn()
  afterFirstPaint(load)
  expect(observed).toEqual([{ type: 'paint', buffered: true }])
  paint('first-paint')
  vi.advanceTimersByTime(0)
  expect(load).not.toHaveBeenCalled()
  paint('first-contentful-paint')
  expect(load).not.toHaveBeenCalled()
  vi.advanceTimersByTime(0)
  expect(load).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(FIRST_PAINT_FALLBACK_MS)
  expect(load).toHaveBeenCalledTimes(1)
})

it('loads after the fallback time when no paint is reported', () => {
  const load = vi.fn()
  afterFirstPaint(load)
  vi.advanceTimersByTime(FIRST_PAINT_FALLBACK_MS - 1)
  expect(load).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(load).toHaveBeenCalledTimes(1)
})

it('loads after the fallback time where paint timing is missing', () => {
  globalThis.PerformanceObserver = undefined as unknown as typeof PerformanceObserver
  const load = vi.fn()
  afterFirstPaint(load)
  vi.advanceTimersByTime(FIRST_PAINT_FALLBACK_MS)
  expect(load).toHaveBeenCalledTimes(1)
})
