import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { clampPixelsPerU, createDefaultViewport, deriveViewBox, fitViewportToBounds, panViewport,
  viewportPointToWorld, wheelZoomPixelsPerU, worldPointToViewport, zoomViewportAtWorldPoint } from './viewport'
import type { ViewportState } from './types'

const state = (x = 0, y = 0, pixelsPerU = 64): ViewportState => ({ centerWorld: { x, y }, pixelsPerU })
const size = { width: 800, height: 480 }
describe('viewBox', () => {
  it.each([
    [640, 640, 0, 0, 64, [-5, -5, 10, 10]],
    [800, 400, 4, 3, 100, [0, 1, 8, 4]],
    [800, 400, -4, -3, 100, [-8, -5, 8, 4]],
    [800, 400, 0, 0, 8, [-50, -25, 100, 50]],
    [800, 400, 0, 0, 400, [-1, -.5, 2, 1]],
  ])('derives %s × %s centered at %s/%s at %s px/u', (width, height, x, y, scale, expected) => {
    expect(Object.values(deriveViewBox(state(x as number, y as number, scale as number),
      { width: width as number, height: height as number }))).toEqual(expected)
  })
  it('resize preserves center / zoom and only derives dimensions', () => {
    const start = state(-8, 4)
    const before = structuredClone(start)
    const a = deriveViewBox(start, size)
    const b = deriveViewBox(start, { width: 400, height: 900 })
    expect(a.width).not.toBe(b.width)
    expect(b.x + b.width / 2).toBe(-8)
    expect(b.y + b.height / 2).toBe(4)
    expect(start).toEqual(before)
  })
})
describe('zoom', () => {
  it.each([[0, 0], [7, -4], [-20, 13]])('preserves anchor %s/%s', (x, y) => {
    const start = state(2, 3)
    const anchor = { x, y }
    const next = zoomViewportAtWorldPoint(start, 160, anchor)
    const before = worldPointToViewport(start, size, anchor)
    const after = worldPointToViewport(next, size, anchor)
    expect(after.x).toBeCloseTo(before.x, 10)
    expect(after.y).toBeCloseTo(before.y, 10)
  })
  it('center zoom keeps the center', () => {
    const start = state(-1, 7)
    expect(zoomViewportAtWorldPoint(start, 80, start.centerWorld)).toEqual(state(-1, 7, 80))
  })
  it.each([[0, 8], [-1, 8], [-Infinity, 8], [Infinity, 512], [NaN, 64], [9999, 512], [64, 64]])(
    'clamps %s to %s', (input, expected) => expect(clampPixelsPerU(input)).toBe(expected))
  it('applies actual clamped zoom to the anchor correction', () => {
    for (const requested of [0, 1e10]) {
      const anchor = { x: -12, y: 7 }
      const next = zoomViewportAtWorldPoint(state(), requested, anchor)
      expect(worldPointToViewport(next, size, anchor)).toEqual(worldPointToViewport(state(), size, anchor))
    }
  })
  it('repeated zoom in/out does not drift', () => {
    let current = state(2, -3)
    for (let i = 0; i < 1000; i++) {
      current = zoomViewportAtWorldPoint(current, current.pixelsPerU * 1.25, { x: 9, y: -6 })
      current = zoomViewportAtWorldPoint(current, current.pixelsPerU / 1.25, { x: 9, y: -6 })
    }
    expect(current.centerWorld.x).toBeCloseTo(2, 10)
    expect(current.centerWorld.y).toBeCloseTo(-3, 10)
    expect(current.pixelsPerU).toBe(64)
  })
  it('pointer anchor invariant over arbitrary sizes, pan and zoom', () => {
    fc.assert(fc.property(
      fc.double({ min: -100, max: 100, noNaN: true }),
      fc.double({ min: -100, max: 100, noNaN: true }),
      fc.integer({ min: 8, max: 512 }), fc.integer({ min: 1, max: 2000 }),
      (x, y, scale, width) => {
        const viewportSize = { width, height: 317 }
        const start = state(x, y, scale)
        const pointer = { x: 137, y: 91 }
        const anchor = viewportPointToWorld(start, viewportSize, pointer)
        const next = zoomViewportAtWorldPoint(start, scale * 1.25, anchor)
        const actual = worldPointToViewport(next, viewportSize, anchor)
        expect(actual.x).toBeCloseTo(pointer.x, 8)
        expect(actual.y).toBeCloseTo(pointer.y, 8)
      }), { seed: 8002 })
  })
  it.each([1e308, -1e308, Infinity, -Infinity, NaN, 0])('wheel %s remains finite and positive', delta => {
    const next = wheelZoomPixelsPerU(64, delta, 0, 400)
    expect(next).toBeGreaterThanOrEqual(8)
    expect(next).toBeLessThanOrEqual(512)
  })
  it('normalizes line / page wheel units', () => {
    expect(wheelZoomPixelsPerU(64, -100, 0, 400)).toBe(80)
    expect(wheelZoomPixelsPerU(64, -6.25, 1, 400)).toBe(80)
    expect(wheelZoomPixelsPerU(64, -.25, 2, 400)).toBe(80)
  })
})
describe('pan', () => {
  it.each([[64, 32, 64, -1, -.5], [-64, -128, 64, 1, 2], [64, -32, 16, -4, 2]])(
    'screen delta %s/%s at %s px/u', (dx, dy, scale, x, y) => {
      expect(panViewport(state(0, 0, scale), { x: dx, y: dy })).toEqual(state(x, y, scale))
    })
  it('uses the immutable start snapshot irrespective of intermediate events', () => {
    const start = Object.freeze({ centerWorld: Object.freeze({ x: 5, y: -2 }), pixelsPerU: 80 })
    panViewport(start, { x: 19, y: -4 })
    panViewport(start, { x: 22, y: 91 })
    expect(panViewport(start, { x: 80, y: 160 })).toEqual(state(4, -4, 80))
    expect(panViewport(start, { x: 80, y: 160 })).toEqual(panViewport(start, { x: 80, y: 160 }))
    expect(start).toEqual(state(5, -2, 80))
  })
})
describe('fit', () => {
  it.each([
    [0, 0, 10, 4, 70.4], [0, 0, 50, 2, 14.08], [0, 0, 2, 30, 12.8],
    [-10, -4, 0, 0, 70.4], [0, 0, 1, 1, 96],
  ])('fits bounds %s/%s/%s/%s', (minX, minY, maxX, maxY, expected) => {
    const bounds = { minX, minY, maxX, maxY }
    const result = fitViewportToBounds(bounds, size)
    expect(result.pixelsPerU).toBeCloseTo(expected)
    expect(result.centerWorld).toEqual({ x: (minX + maxX) / 2, y: (minY + maxY) / 2 })
    const a = worldPointToViewport(result, size, { x: minX, y: minY })
    const b = worldPointToViewport(result, size, { x: maxX, y: maxY })
    expect(a.x).toBeGreaterThanOrEqual(48 - 1e-9)
    expect(a.y).toBeGreaterThanOrEqual(48 - 1e-9)
    expect(b.x).toBeLessThanOrEqual(size.width - 48 + 1e-9)
    expect(b.y).toBeLessThanOrEqual(size.height - 48 + 1e-9)
  })
  it('empty layout has a deterministic reset', () => expect(fitViewportToBounds(undefined, size)).toEqual(createDefaultViewport()))
  it('tiny containers respect the minimum zoom even when padding cannot fit', () => {
    expect(fitViewportToBounds({ minX: 0, minY: 0, maxX: 20, maxY: 20 }, { width: 30, height: 20 }).pixelsPerU).toBe(8)
  })
})
describe('World ↔ viewport px round-trip', () => {
  it.each([8, 16, 64, 128, 512])('round-trip with pan / negative coordinates at %s px/u', scale => {
    const start = state(-3, 8, scale)
    const world = { x: -17.125, y: 6.38 }
    const back = viewportPointToWorld(start, size, worldPointToViewport(start, size, world))
    expect(back.x).toBeCloseTo(world.x, 10)
    expect(back.y).toBeCloseTo(world.y, 10)
  })
})
