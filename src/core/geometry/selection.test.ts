import { describe, expect, it } from 'vitest'
import type { KeyShape } from '../model/geometry'
import { localShapeBounds } from './keyShape'
import { boundsVertices, containsPoint, pointsBounds } from './rect'
import { computeSelectionBounds, keyWorldBounds, keyWorldVertices, selectionAnchors } from './selection'
import type { KeyGeometrySnapshot } from './selection'
import { localToWorld } from './transform'

const primary: KeyShape = { primary: { width: 2, height: 1 }, stepped: false }
const iso: KeyShape = {
  primary: { width: 1.25, height: 2 },
  secondary: { offsetX: -0.25, offsetY: 0, width: 1.5, height: 1 }, stepped: true,
}
const key: KeyGeometrySnapshot = { id: 'a', position: { x: -3, y: -2 }, rotation: 0, shape: primary }

function expectBounds(actual: ReturnType<typeof keyWorldBounds>, expected: ReturnType<typeof keyWorldBounds>) {
  for (const field of ['minX', 'minY', 'maxX', 'maxY'] as const) expect(actual[field]).toBeCloseTo(expected[field], 12)
}

describe('World Geometry and Selection (§18.2)', () => {
  it.each([0, 90, 15])('computes primary AABB at %s degrees with negative position', rotation => {
    const c = Math.cos(rotation * Math.PI / 180)
    const s = Math.sin(rotation * Math.PI / 180)
    expectBounds(keyWorldBounds({ ...key, rotation }), {
      minX: -3 - s, minY: -2, maxX: -3 + 2 * c, maxY: -2 + 2 * s + c,
    })
  })
  it('returns all transformed primary and secondary vertices in order', () => {
    const vertices = keyWorldVertices({ ...key, shape: iso, rotation: 90 })
    const expected = [[-3, -2], [-3, -0.75], [-5, -0.75], [-5, -2],
      [-3, -2.25], [-3, -0.75], [-4, -0.75], [-4, -2.25]]
    expect(vertices).toHaveLength(8)
    vertices.forEach((point, i) => {
      expect(point.x).toBeCloseTo(expected[i][0], 12)
      expect(point.y).toBeCloseTo(expected[i][1], 12)
    })
  })
  it.each([0, 90, 15])('uses the actual ISO geometry at %s degrees, excluding the missing lower-left corner', rotation => {
    const sample = { ...key, shape: iso, rotation }
    const c = Math.cos(rotation * Math.PI / 180)
    const s = Math.sin(rotation * Math.PI / 180)
    const bounds = keyWorldBounds(sample)
    expectBounds(bounds, {
      minX: -3 + Math.min(-2 * s, -0.25 * c - s), minY: -2 - 0.25 * s,
      maxX: -3 + 1.25 * c, maxY: -2 + 1.25 * s + 2 * c,
    })
    if (rotation === 15) {
      const falseBounds = pointsBounds(boundsVertices(localShapeBounds(iso)).map(p => localToWorld(p, sample.position, rotation)))!
      expect(bounds.minX).toBeGreaterThan(falseBounds.minX + 0.1)
    }
  })
  it('has no bounds or anchors for an empty selection', () => {
    expect(computeSelectionBounds([])).toBeUndefined()
    expect(selectionAnchors([])).toBeUndefined()
    expect(pointsBounds([])).toBeUndefined()
  })
  it('uses current World AABB even for one selected key', () => {
    const sample = { ...key, shape: iso, rotation: 15 }
    expect(computeSelectionBounds([sample])).toEqual(keyWorldBounds(sample))
  })
  it('encloses all mixed rotated geometry and has tight extrema', () => {
    const keys = [key, { ...key, id: 'b', position: { x: 4, y: 3 }, rotation: 90, shape: iso },
      { ...key, id: 'c', position: { x: -5, y: 1 }, rotation: 15 }]
    const bounds = computeSelectionBounds(keys)!
    const points = keys.flatMap(keyWorldVertices)
    for (const point of points) expect(containsPoint(bounds, point)).toBe(true)
    expectBounds(bounds, { minX: -5 - Math.sin(Math.PI / 12), minY: -2, maxX: 4, maxY: 4.25 })
    for (const [field, coordinate] of [['minX', 'x'], ['maxX', 'x'], ['minY', 'y'], ['maxY', 'y']] as const) {
      expect(points.some(p => Math.abs(p[coordinate] - bounds[field]) < 1e-9)).toBe(true)
    }
  })
  it('returns the nine World AABB anchors', () => {
    expect(selectionAnchors([key, { ...key, id: 'b', position: { x: 1, y: 1 } }])).toEqual({
      'top-left': { x: -3, y: -2 }, 'top-center': { x: 0, y: -2 }, 'top-right': { x: 3, y: -2 },
      'center-left': { x: -3, y: 0 }, center: { x: 0, y: 0 }, 'center-right': { x: 3, y: 0 },
      'bottom-left': { x: -3, y: 2 }, 'bottom-center': { x: 0, y: 2 }, 'bottom-right': { x: 3, y: 2 },
    })
  })
  it('ignores decorations and does not mutate frozen snapshots, shapes or selections', () => {
    const shape = Object.freeze({ ...iso, primary: Object.freeze({ ...iso.primary }), secondary: Object.freeze({ ...iso.secondary! }) })
    const sample = Object.freeze({ ...key, shape, position: Object.freeze({ ...key.position }), legend: 'wide text', stroke: 20, groupDecoration: 100 })
    const keys = Object.freeze([sample])
    const before = structuredClone(keys)
    keyWorldVertices(sample)
    selectionAnchors(keys)
    expect(computeSelectionBounds(keys)).toEqual(keyWorldBounds({ ...key, shape: { ...iso, stepped: false } }))
    expect(keys).toEqual(before)
  })
})
