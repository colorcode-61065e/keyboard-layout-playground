import { describe, expect, it } from 'vitest'
import { VIEWPORT_TOKENS } from './tokens'
import { calculatePinchViewport, MIN_PINCH_START_DISTANCE_PX } from './pinch'
import { worldPointToViewport } from './viewport'

const base = {
  startViewport: { centerWorld: { x: -3, y: 4 }, pixelsPerU: 64 },
  viewportSize: { width: 800, height: 500 },
  startPointerA: { x: 300, y: 250 }, startPointerB: { x: 500, y: 250 },
  currentPointerA: { x: 300, y: 250 }, currentPointerB: { x: 500, y: 250 },
}

describe('start-snapshot pinch viewport calculation', () => {
  it('returns the start viewport for identical pointers without mutating input', () => {
    const input = structuredClone(base)
    const before = structuredClone(input)
    expect(calculatePinchViewport(input)).toEqual(base.startViewport)
    expect(input).toEqual(before)
  })
  it.each([[2, 128], [.5, 32]] as const)('scales distance by %s', (scale, expected) => {
    const half = 100 * scale
    expect(calculatePinchViewport({ ...base,
      currentPointerA: { x: 400 - half, y: 250 }, currentPointerB: { x: 400 + half, y: 250 } })?.pixelsPerU).toBe(expected)
  })
  it('translates the centroid as a two-pointer pan', () => {
    const next = calculatePinchViewport({ ...base,
      currentPointerA: { x: 364, y: 218 }, currentPointerB: { x: 564, y: 218 } })!
    expect(next).toEqual({ centerWorld: { x: -4, y: 4.5 }, pixelsPerU: 64 })
  })
  it('combines zoom and centroid translation while keeping anchorWorld under the current centroid', () => {
    const next = calculatePinchViewport({ ...base,
      currentPointerA: { x: 264, y: 190 }, currentPointerB: { x: 664, y: 190 } })!
    expect(next.pixelsPerU).toBe(128)
    expect(worldPointToViewport(next, base.viewportSize, base.startViewport.centerWorld)).toEqual({ x: 464, y: 190 })
  })
  it('clamps to existing minimum and maximum viewport tokens', () => {
    expect(calculatePinchViewport({ ...base,
      currentPointerA: { x: 399, y: 250 }, currentPointerB: { x: 401, y: 250 } })?.pixelsPerU).toBe(VIEWPORT_TOKENS.minPixelsPerU)
    expect(calculatePinchViewport({ ...base,
      currentPointerA: { x: -600, y: 250 }, currentPointerB: { x: 1400, y: 250 } })?.pixelsPerU).toBe(VIEWPORT_TOKENS.maxPixelsPerU)
  })
  it('supports non-square viewport sizes and negative world coordinates', () => {
    const next = calculatePinchViewport({ ...base, viewportSize: { width: 390, height: 844 },
      startPointerA: { x: 45, y: 200 }, startPointerB: { x: 145, y: 200 },
      currentPointerA: { x: 95, y: 300 }, currentPointerB: { x: 195, y: 300 } })!
    expect(next.centerWorld.x).toBeCloseTo(-3.78125)
    expect(next.centerWorld.y).toBeCloseTo(2.4375)
  })
  it.each([
    { startViewport: { centerWorld: { x: Infinity, y: 0 }, pixelsPerU: 64 } },
    { viewportSize: { width: NaN, height: 500 } },
    { currentPointerA: { x: 0, y: -Infinity } },
  ])('rejects non-finite input %#', invalid => {
    expect(calculatePinchViewport({ ...base, ...invalid })).toBeUndefined()
  })
  it('rejects zero and named near-zero start distances deterministically', () => {
    expect(calculatePinchViewport({ ...base, startPointerB: { ...base.startPointerA } })).toBeUndefined()
    expect(calculatePinchViewport({ ...base,
      startPointerB: { x: base.startPointerA.x + MIN_PINCH_START_DISTANCE_PX / 2, y: base.startPointerA.y } })).toBeUndefined()
    expect(calculatePinchViewport({ ...base, minimumStartDistancePx: 4,
      startPointerB: { x: base.startPointerA.x + 3.99, y: base.startPointerA.y } })).toBeUndefined()
  })
  it('is independent of intermediate event count', () => {
    const final = { currentPointerA: { x: 250, y: 300 }, currentPointerB: { x: 650, y: 340 } }
    const direct = calculatePinchViewport({ ...base, ...final })
    calculatePinchViewport({ ...base, currentPointerA: { x: 290, y: 260 }, currentPointerB: { x: 530, y: 270 } })
    calculatePinchViewport({ ...base, currentPointerA: { x: 270, y: 280 }, currentPointerB: { x: 590, y: 300 } })
    expect(calculatePinchViewport({ ...base, ...final })).toEqual(direct)
  })
  it('removes negative zero from output', () => {
    const next = calculatePinchViewport({ ...base,
      startViewport: { centerWorld: { x: -0, y: -0 }, pixelsPerU: 64 } })!
    expect(Object.is(next.centerWorld.x, -0)).toBe(false)
    expect(Object.is(next.centerWorld.y, -0)).toBe(false)
  })
})
