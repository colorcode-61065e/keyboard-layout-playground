import { describe, expect, it } from 'vitest'
import { advanceViewportForEdgeAutoPan, calculateEdgeAutoPanVelocity,
  EDGE_AUTO_PAN_TOKENS as T } from './edgeAutoPan'

const size = { width: 400, height: 300 }

describe('edge auto-pan velocity', () => {
  it.each([
    ['center', { x: 200, y: 150 }],
    ['outside activation zones', { x: 100, y: 100 }],
    ['left zone boundary', { x: 48, y: 150 }],
    ['right zone boundary', { x: 352, y: 150 }],
  ])('is zero at %s', (_name, point) => {
    expect(calculateEdgeAutoPanVelocity(point, size)).toEqual({ x: 0, y: 0 })
  })

  it('uses linear signed velocity on every axis', () => {
    expect(calculateEdgeAutoPanVelocity({ x: 24, y: 150 }, size)).toEqual({ x: -240, y: 0 })
    expect(calculateEdgeAutoPanVelocity({ x: 376, y: 150 }, size)).toEqual({ x: 240, y: 0 })
    expect(calculateEdgeAutoPanVelocity({ x: 200, y: 24 }, size)).toEqual({ x: 0, y: -240 })
    expect(calculateEdgeAutoPanVelocity({ x: 200, y: 276 }, size)).toEqual({ x: 0, y: 240 })
  })

  it('reaches maximum at and beyond each edge', () => {
    expect(calculateEdgeAutoPanVelocity({ x: 0, y: 150 }, size)).toEqual({ x: -480, y: 0 })
    expect(calculateEdgeAutoPanVelocity({ x: 450, y: 150 }, size)).toEqual({ x: 480, y: 0 })
    expect(calculateEdgeAutoPanVelocity({ x: 200, y: -20 }, size)).toEqual({ x: 0, y: -480 })
    expect(calculateEdgeAutoPanVelocity({ x: 200, y: 320 }, size)).toEqual({ x: 0, y: 480 })
  })

  it('supports corners and clamps diagonal magnitude to maximum speed', () => {
    const value = calculateEdgeAutoPanVelocity({ x: 0, y: 0 }, size)
    expect(value.x).toBeCloseTo(-T.maximumSpeedPxPerSecond / Math.sqrt(2))
    expect(value.y).toBeCloseTo(-T.maximumSpeedPxPerSecond / Math.sqrt(2))
    expect(Math.hypot(value.x, value.y)).toBeCloseTo(T.maximumSpeedPxPerSecond)
  })

  it.each([
    [{ x: Number.NaN, y: 10 }, size],
    [{ x: 10, y: 10 }, { width: 0, height: 300 }],
    [{ x: 10, y: 10 }, { width: 400, height: Number.POSITIVE_INFINITY }],
  ])('returns deterministic zero for invalid input', (point, viewport) => {
    expect(calculateEdgeAutoPanVelocity(point, viewport)).toEqual({ x: 0, y: 0 })
  })

  it('does not mutate inputs', () => {
    const point = { x: 2, y: 298 }
    const viewport = { ...size }
    const before = structuredClone({ point, viewport })
    calculateEdgeAutoPanVelocity(point, viewport)
    expect({ point, viewport }).toEqual(before)
  })

  it('moves centerWorld right for a right-edge pointer without device-pixel scaling', () => {
    const start = { centerWorld: { x: 0, y: 0 }, pixelsPerU: 60 }
    const velocity = calculateEdgeAutoPanVelocity({ x: 400, y: 150 }, size)
    expect(advanceViewportForEdgeAutoPan(start, velocity, 1000)).toEqual({
      centerWorld: { x: 8, y: 0 }, pixelsPerU: 60,
    })
  })

  it('is frame-rate independent and rejects non-finite time', () => {
    const start = { centerWorld: { x: 1, y: 2 }, pixelsPerU: 80 }
    const velocity = { x: 320, y: -160 }
    const one = advanceViewportForEdgeAutoPan(start, velocity, 1000)
    let many = start
    for (let i = 0; i < 100; i++) many = advanceViewportForEdgeAutoPan(many, velocity, 10)
    expect(many.centerWorld.x).toBeCloseTo(one.centerWorld.x)
    expect(many.centerWorld.y).toBeCloseTo(one.centerWorld.y)
    expect(advanceViewportForEdgeAutoPan(start, velocity, Number.NaN)).toBe(start)
  })
})
