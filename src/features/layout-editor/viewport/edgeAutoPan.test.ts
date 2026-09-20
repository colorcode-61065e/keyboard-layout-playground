import { describe, expect, it, vi } from 'vitest'
import { createEdgeAutoPanDriver } from './edgeAutoPan'

function setup() {
  let state = { centerWorld: { x: 0, y: 0 }, pixelsPerU: 80 }
  let pointer = { x: 399, y: 150 }
  let nextId = 1
  const frames = new Map<number, globalThis.FrameRequestCallback>()
  const cancelFrame = vi.fn((id: number) => { frames.delete(id) })
  const onFrame = vi.fn()
  const statuses: unknown[] = []
  const driver = createEdgeAutoPanDriver({
    viewport: {
      getState: () => state,
      getSize: () => ({ width: 400, height: 300 }),
      setState: next => { state = next },
      clientToViewportLocal: client => ({ ...client }),
      clientToWorld: client => ({ ...client }),
    },
    onFrame,
    onStatusChange: status => statuses.push(status),
    requestFrame: callback => { const id = nextId++; frames.set(id, callback); return id },
    cancelFrame,
    maximumFrameDeltaMs: 50,
  })
  const run = (timestamp: number) => {
    const entry = frames.entries().next().value as [number, globalThis.FrameRequestCallback] | undefined
    if (!entry) throw new Error('No scheduled frame')
    frames.delete(entry[0])
    entry[1](timestamp)
  }
  return { driver, frames, cancelFrame, onFrame, statuses, run, state: () => state,
    setPointer: (value: { x: number; y: number }) => { pointer = value; driver.updatePointer(pointer) } }
}

describe('edge auto-pan rAF driver', () => {
  it('creates one loop, continues without pointermove, and uses clamped frame dt', () => {
    const h = setup()
    h.driver.updatePointer({ x: 399, y: 150 })
    h.driver.updatePointer({ x: 399, y: 150 })
    expect(h.frames.size).toBe(1)
    h.run(0)
    expect(h.state().centerWorld.x).toBe(0)
    h.run(1000)
    expect(h.state().centerWorld.x).toBeGreaterThan(0)
    expect(h.state().centerWorld.x).toBeLessThanOrEqual(480 * .05 / 80)
    expect(h.onFrame).toHaveBeenCalledTimes(1)
    expect(h.frames.size).toBe(1)
  })

  it('stops on zone exit and leaves no stale rAF', () => {
    const h = setup()
    h.driver.updatePointer({ x: 399, y: 150 })
    expect(h.driver.hasScheduledFrame()).toBe(true)
    h.driver.updatePointer({ x: 200, y: 150 })
    expect(h.driver.hasScheduledFrame()).toBe(false)
    expect(h.frames.size).toBe(0)
    expect(h.driver.getStatus()).toEqual({ active: false, velocity: { x: 0, y: 0 } })
  })

  it.each(['pointerup', 'cancel', 'lost capture', 'Escape', 'blur', 'preempt', 'replace', 'detach'])(
    'stop cleanup is idempotent for %s',
    () => {
      const h = setup()
      h.driver.updatePointer({ x: 399, y: 150 })
      h.driver.stop()
      h.driver.stop()
      expect(h.frames.size).toBe(0)
      expect(h.driver.hasScheduledFrame()).toBe(false)
    },
  )
})
