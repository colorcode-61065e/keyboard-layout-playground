import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { pointConvexDistance } from '../geometry/convexGap'
import { localToWorld } from '../geometry/transform'
import type { Point } from '../model/geometry'
import { computeRoundedOutlines, curvePoint, outlineContains, outlinePath } from './roundedOutline'
import type { RoundedOutline } from './roundedOutline'

const REACH = 1, MARGIN = .3
const rect = (x: number, y: number, width = 1, height = 1, angle = 0): Point[] =>
  [[0, 0], [width, 0], [width, height], [0, height]].map(([px, py]) => localToWorld({ x: px, y: py }, { x, y }, angle))
const outline = (...shapes: Point[][]) => computeRoundedOutlines(shapes, REACH, [MARGIN])[0]
const samples = ({ loops }: RoundedOutline) => loops.flat().flatMap(curve => [0, .2, .4, .6, .8].map(t => curvePoint(curve, t)))
const keepsMargin = (result: RoundedOutline, shapes: Point[][]) => samples(result).every(p =>
  shapes.every(shape => pointConvexDistance(shape, p) >= MARGIN - 1e-4)) && shapes.flat().every(p => outlineContains(result, p))

describe('rounded outline around convex shapes', () => {
  it('goes around one rectangle at the margin, with corners of that radius', () => {
    const result = outline(rect(0, 0, 2, 1))
    expect(result.bounds).toEqual({ minX: -.3, minY: -.3, maxX: 2.3, maxY: 1.3 })
    expect(outlinePath(result)).toBe('M 0 1.3 A 0.3 0.3 0 0 1 -0.3 1 L -0.3 0 A 0.3 0.3 0 0 1 0 -0.3 L 2 -0.3 A 0.3 0.3 0 0 1 2.3 0 L 2.3 1 A 0.3 0.3 0 0 1 2 1.3 L 0 1.3 Z')
  })
  it('draws a row and a block of touching rectangles as one, without a trace of the seams', () => {
    const block = Array.from({ length: 12 }, (_, i) => rect(i % 4, Math.floor(i / 4)))
    expect(outline(...block).loops.flat()).toHaveLength(8)
    expect(outline(...block).bounds).toEqual(outline(rect(0, 0, 4, 3)).bounds)
    const turned = block.map(shape => shape.map(p => localToWorld(p, { x: 3, y: 2 }, 17)))
    expect(outline(...turned).loops.flat()).toHaveLength(8)
  })
  it('fills holes and narrow notches, and keeps a wide one open', () => {
    const ring = [rect(0, 0, 6, 1), rect(0, 5, 6, 1), rect(0, 1, 1, 4), rect(5, 1, 1, 4)]
    expect(outline(...ring).loops).toHaveLength(1)
    expect(outlineContains(outline(...ring), { x: 3, y: 3 })).toBe(true)
    const notch = (width: number) => outline(rect(0, 0, 2, 3), rect(2, 2, width, 1), rect(2 + width, 0, 2, 3))
    expect(outlineContains(notch(1), { x: 2.5, y: .5 })).toBe(true)
    expect(outlineContains(notch(4), { x: 4, y: .5 })).toBe(false)
  })
  it('stays in one piece across a gap of 0.75, even from corner to corner', () => {
    const side = .75 / Math.SQRT2
    for (const other of [rect(1.75, 0), rect(1.75, 1), rect(1 + side, 1 + side)]) {
      const result = outline(rect(0, 0), other)
      expect(result.loops).toHaveLength(1)
      expect(keepsMargin(result, [rect(0, 0), other])).toBe(true)
    }
  })
  it('follows shapes exactly twice the reach apart, whose grown edges touch in one point', () => {
    for (const shapes of [[rect(0, 0, 1, 3), rect(1, 2, 2, 1), rect(3, 0, 1, 3)], [rect(0, 0), rect(3, 0), rect(0, 1, 4, 1)]]) {
      const result = outline(...shapes)
      expect(result.loops).toHaveLength(1)
      expect(result.loops[0].some(curve => curve.kind === 'arc' && curve.sweep < 0)).toBe(true)
      expect(keepsMargin(result, shapes)).toBe(true)
    }
  })
  it('keeps the margin around any chain of turned rectangles, in one piece', () => {
    const step = fc.record({ width: fc.integer({ min: 4, max: 12 }), height: fc.integer({ min: 4, max: 8 }),
      angle: fc.constantFrom(0, 0, 0, 10, -10, 12.5, 45, 90, 33.3), dx: fc.integer({ min: 0, max: 5 }), dy: fc.integer({ min: -5, max: 5 }) })
    fc.assert(fc.property(fc.array(step, { minLength: 1, maxLength: 12 }), steps => {
      let x = 0, y = 0
      const shapes = steps.map(({ width, height, angle, dx, dy }) => { x += dx / 4; y += dy / 4; return rect(x, y, width / 4, height / 4, angle) })
      // Only what the caller promises: one group. Overlapping starts guarantee it here.
      const linked = shapes.filter((shape, index) => index === 0 || shapes.slice(0, index).some(other => shape.some(p => pointConvexDistance(other, p) < .7)))
      if (linked.length !== shapes.length) return
      const result = outline(...shapes)
      expect(result.loops).toHaveLength(1)
      expect(keepsMargin(result, shapes)).toBe(true)
      const points = samples(result)
      expect(Math.min(...points.map(p => p.x))).toBeGreaterThanOrEqual(result.bounds.minX - 1e-4)
      expect(Math.max(...points.map(p => p.y))).toBeLessThanOrEqual(result.bounds.maxY + 1e-4)
    }), { numRuns: 400, seed: 20261231 })
  })
  it('puts up with positions that are a rounding error apart', () => {
    for (const noise of [1e-12, 1e-9, 1e-7, 1e-6, 1e-5, 1e-4, 1e-3]) {
      const shapes = Array.from({ length: 15 }, (_, i) => rect(i % 5 + noise * (i % 3), Math.floor(i / 5) - noise * (i % 2)))
      const result = outline(...shapes)
      expect(result.loops).toHaveLength(1)
      expect(keepsMargin(result, shapes)).toBe(true)
      expect(result.bounds.maxX).toBeCloseTo(5.3, 2)
    }
  })
})
