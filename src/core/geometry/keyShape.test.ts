import { describe, expect, it } from 'vitest'
import type { KeyShape } from '../model/geometry'
import { GEOMETRY_EPSILON } from './angle'
import { hitTestLocalShape, hitTestWorldShape, localShapeBounds, shapeRectangles } from './keyShape'
import { boundsAnchors, boundsMidpoint, containsPoint } from './rect'
import { localToWorld } from './transform'

const primary: KeyShape = { primary: { width: 1, height: 1 }, stepped: false }
const iso: KeyShape = {
  primary: { width: 1.25, height: 2 },
  secondary: { offsetX: -0.25, offsetY: 0, width: 1.5, height: 1 },
  stepped: true,
}

describe('Shape / Bounds (§18.2)', () => {
  it('constructs the primary rectangle', () => {
    expect(shapeRectangles(primary)).toEqual([{ minX: 0, minY: 0, maxX: 1, maxY: 1 }])
    expect(localShapeBounds(primary)).toEqual({ minX: 0, minY: 0, maxX: 1, maxY: 1 })
  })
  it.each([
    ['left', -0.5, 0, -0.5, 0, 1, 1],
    ['right', 0.5, 0, 0, 0, 1.5, 1],
    ['up', 0, -0.5, 0, -0.5, 1, 1],
    ['down', 0, 0.5, 0, 0, 1, 1.5],
  ] as const)('includes secondary extending %s', (_, offsetX, offsetY, minX, minY, maxX, maxY) => {
    expect(localShapeBounds({ ...primary, secondary: { offsetX, offsetY, width: 1, height: 1 } })).toEqual({ minX, minY, maxX, maxY })
  })
  it('constructs ISO rectangles, bounds and all nine anchors', () => {
    expect(shapeRectangles(iso)).toEqual([
      { minX: 0, minY: 0, maxX: 1.25, maxY: 2 },
      { minX: -0.25, minY: 0, maxX: 1.25, maxY: 1 },
    ])
    const bounds = localShapeBounds(iso)
    expect(bounds).toEqual({ minX: -0.25, minY: 0, maxX: 1.25, maxY: 2 })
    expect(boundsMidpoint(bounds)).toEqual({ x: 0.5, y: 1 })
    expect(boundsAnchors(bounds)).toEqual({
      'top-left': { x: -0.25, y: 0 }, 'top-center': { x: 0.5, y: 0 }, 'top-right': { x: 1.25, y: 0 },
      'center-left': { x: -0.25, y: 1 }, center: { x: 0.5, y: 1 }, 'center-right': { x: 1.25, y: 1 },
      'bottom-left': { x: -0.25, y: 2 }, 'bottom-center': { x: 0.5, y: 2 }, 'bottom-right': { x: 1.25, y: 2 },
    })
  })
  it('ignores stepped and preserves sub-unit sizes and input data', () => {
    expect(localShapeBounds({ ...iso, stepped: false })).toEqual(localShapeBounds(iso))
    const shape = Object.freeze({ primary: Object.freeze({ width: 0.85, height: 0.9 }), stepped: true })
    const rectangles = shapeRectangles(shape)
    rectangles[0].maxX = 99
    expect(localShapeBounds(shape).maxX).toBe(0.85)
    expect(localShapeBounds(shape).maxY).toBe(0.9)
  })
})

describe('union Hit Test (§18.3)', () => {
  it.each([
    ['primary only', 0.5, 1.5, true], ['secondary only', -0.125, 0.5, true],
    ['overlap', 0.5, 0.5, true], ['outside', 2, 2, false],
    ['inside bounds but outside union', -0.125, 1.5, false],
    ['primary boundary', 1.25, 2, true], ['secondary boundary', -0.25, 0, true],
  ] as const)('%s', (_, x, y, expected) => {
    expect(hitTestLocalShape(iso, { x, y })).toBe(expected)
    expect(hitTestLocalShape({ ...iso, stepped: false }, { x, y })).toBe(expected)
  })
  it('does not substitute the bounding box for the shape', () => {
    const point = { x: -0.125, y: 1.5 }
    expect(containsPoint(localShapeBounds(iso), point)).toBe(true)
    expect(hitTestLocalShape(iso, point)).toBe(false)
    expect(hitTestLocalShape(primary, { x: 0.5, y: 0.5 })).toBe(true)
    expect(hitTestLocalShape(primary, { x: -0.1, y: 0.5 })).toBe(false)
  })
  it.each([0, 15, 90])('tests World points at %s degrees', rotation => {
    const position = { x: -2, y: 3 }
    for (const [x, y, hit] of [[-0.125, 0.5, true], [0.5, 1.5, true], [-0.125, 1.5, false], [2, 2, false]] as const) {
      expect(hitTestWorldShape(iso, localToWorld({ x, y }, position, rotation), position, rotation)).toBe(hit)
    }
  })
  it('hits an independently calculated rotated point', () => {
    expect(hitTestWorldShape(primary, { x: -2.5, y: 3.5 }, { x: -2, y: 3 }, 90)).toBe(true)
  })
  it.each([0, 0.5, 1, 2])('uses epsilon at all four edges, distance = %s epsilon', factor => {
    const d = GEOMETRY_EPSILON * factor
    for (const point of [{ x: -d, y: 0.5 }, { x: 1 + d, y: 0.5 }, { x: 0.5, y: -d }, { x: 0.5, y: 1 + d }]) {
      expect(hitTestLocalShape(primary, point)).toBe(factor <= 1)
    }
  })
})
