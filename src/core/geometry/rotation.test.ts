import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import type { Point } from '../model/geometry'
import { anglesAlmostEqual, GEOMETRY_EPSILON, normalizeDegrees, shortestAngleDegrees } from './angle'
import { addPoints, pointsAlmostEqual, rotatePoint } from './point'
import type { Anchor } from './rect'
import { keyAnchorWorld, pointerRotationDelta, rotateKeyAroundAnchor, rotateKeyAroundPivot, rotateKeysAroundPivot, rotateKeysIndividually, rotateSelectionAroundAnchor } from './rotation'
import { keyWorldVertices, selectionAnchors } from './selection'
import type { KeyGeometrySnapshot } from './selection'

const anchors: Anchor[] = ['top-left', 'top-center', 'top-right', 'center-left', 'center', 'center-right', 'bottom-left', 'bottom-center', 'bottom-right']
const keys: KeyGeometrySnapshot[] = [
  { id: 'a', position: { x: -3, y: -2 }, rotation: 350, shape: { primary: { width: 2, height: 1 }, stepped: false } },
  { id: 'b', position: { x: 5, y: 3 }, rotation: 15, shape: { primary: { width: 1.25, height: 2 }, secondary: { offsetX: -0.25, offsetY: 0, width: 1.5, height: 1 }, stepped: true } },
  { id: 'c', position: { x: 2, y: -4 }, rotation: 90, shape: { primary: { width: 0.85, height: 0.9 }, stepped: false } },
]
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

function expectFixedPivot(before: KeyGeometrySnapshot, after: KeyGeometrySnapshot, anchor: Anchor) {
  expect(pointsAlmostEqual(keyAnchorWorld(before, anchor), keyAnchorWorld(after, anchor))).toBe(true)
}

describe('shortest-angle (§9.1)', () => {
  it.each([[0, 0], [90, 90], [-90, -90], [170, 170], [-170, -170], [180, 180], [-180, 180], [190, -170], [270, -90], [360, 0]])('%s becomes %s', (angle, expected) => {
    expect(shortestAngleDegrees(angle)).toBe(expected)
    const pivot = { x: -3, y: 2 }
    const actual = pointerRotationDelta(pivot, addPoints(pivot, { x: 2, y: 0 }), addPoints(pivot, rotatePoint({ x: 2, y: 0 }, angle)))
    expect(actual).toBeCloseTo(expected, 10)
    expect(actual).toBeGreaterThan(-180)
    expect(actual).toBeLessThanOrEqual(180)
  })
  it('crosses the atan2 branch cut using the shortest difference', () => {
    expect(pointerRotationDelta({ x: 0, y: 0 }, rotatePoint({ x: 1, y: 0 }, 170), rotatePoint({ x: 1, y: 0 }, -170))).toBeCloseTo(20, 12)
  })
  it.each([0, GEOMETRY_EPSILON / 2, GEOMETRY_EPSILON])('returns zero for either degenerate vector at distance %s', d => {
    const pivot = Object.freeze({ x: 0, y: 0 })
    const near = Object.freeze({ x: d, y: 0 })
    expect(pointerRotationDelta(pivot, near, { x: 0, y: 1 })).toBe(0)
    expect(pointerRotationDelta(pivot, { x: 0, y: 1 }, near)).toBe(0)
  })
  it('does not suppress a defined vector outside numerical epsilon', () => {
    expect(pointerRotationDelta({ x: 0, y: 0 }, { x: 2e-9, y: 0 }, { x: 0, y: 2e-9 })).toBe(90)
  })
  it('is independent of intermediate paths, including a pivot endpoint', () => {
    const pivot = keyAnchorWorld(keys[0], 'center')
    const start = addPoints(pivot, { x: 2, y: 0 })
    for (const end of [addPoints(pivot, { x: 0, y: -2 }), pivot]) {
      const expected = rotateKeysIndividually(keys, 'center', 'a', start, end)
      for (const path of [[10, 20], [90, 180, 270, 360, 450, 720], [-45]]) {
        for (const angle of path) rotateKeysIndividually(keys, 'center', 'a', start, addPoints(pivot, rotatePoint({ x: 2, y: 0 }, angle)))
        expect(rotateKeysIndividually(keys, 'center', 'a', start, end)).toEqual(expected)
      }
      if (end === pivot) expect(expected).toEqual(keys)
    }
  })
})

describe('single Key anchor rotation (§18.4)', () => {
  it.each(anchors)('fixes %s for rotated, negative-coordinate and ISO keys', anchor => {
    for (const key of keys) {
      const after = rotateKeyAroundAnchor(key, anchor, 20)
      expectFixedPivot(key, after, anchor)
      expect(after.rotation).toBe(normalizeDegrees(key.rotation + 20))
      expect(after.shape).toBe(key.shape)
    }
  })
  it('updates position and rotation together using an independently known pivot result', () => {
    const key = { ...keys[0], position: { x: 2, y: 1 }, rotation: 350 }
    const after = rotateKeyAroundPivot(key, { x: 1, y: 1 }, 90)
    expect(pointsAlmostEqual(after.position, { x: 1, y: 2 })).toBe(true)
    expect(after.rotation).toBe(80)
    expect(rotateKeyAroundPivot(key, { x: 1, y: 1 }, 20).rotation).toBe(10)
  })
  it('recomputes a different anchor from committed geometry for the next operation', () => {
    const original = keys[1]
    const first = rotateKeyAroundAnchor(original, 'top-left', 15)
    expect(pointsAlmostEqual(keyAnchorWorld(original, 'bottom-right'), keyAnchorWorld(first, 'bottom-right'))).toBe(false)
    const second = rotateKeyAroundAnchor(first, 'bottom-right', -70)
    expectFixedPivot(first, second, 'bottom-right')
    expect(second.rotation).toBe(320)
    expect(Object.keys(second).sort()).toEqual(['id', 'position', 'rotation', 'shape'])
  })
})

describe('individual rotation with explicit Rotation Reference Key', () => {
  it.each(anchors)('shares anchor type %s and only the reference delta', anchor => {
    const pivotA = keyAnchorWorld(keys[0], anchor)
    const pivotB = keyAnchorWorld(keys[1], anchor)
    expect(pointsAlmostEqual(pivotA, pivotB)).toBe(false)
    const start = addPoints(pivotA, { x: 2, y: 0 })
    const current = addPoints(pivotA, rotatePoint({ x: 2, y: 0 }, 20))
    expect(Math.abs(pointerRotationDelta(pivotB, start, current) - 20)).toBeGreaterThan(1)
    const after = rotateKeysIndividually(keys, anchor, 'a', start, current)
    after.forEach((key, i) => {
      expectFixedPivot(keys[i], key, anchor)
      expect(key.rotation).toBeCloseTo(normalizeDegrees(keys[i].rotation + 20), 10)
      expect(key.rotation).toBeGreaterThanOrEqual(0)
      expect(key.rotation).toBeLessThan(360)
    })
  })
  it('honors an explicitly selected reference other than the first key', () => {
    const pivot = keyAnchorWorld(keys[1], 'top-left')
    const after = rotateKeysIndividually(keys, 'top-left', 'b', addPoints(pivot, { x: 1, y: 0 }), addPoints(pivot, { x: 0, y: -1 }))
    after.forEach((key, i) => expect(key.rotation).toBe(normalizeDegrees(keys[i].rotation - 90)))
  })
  it('rejects missing reference IDs, including an empty target set', () => {
    for (const targets of [keys, []]) expect(() => rotateKeysIndividually(targets, 'center', 'missing', { x: 1, y: 0 }, { x: 0, y: 1 })).toThrow(RangeError)
  })
})

describe('common pivot rigid rotation', () => {
  it.each(anchors)('rotates all geometry rigidly about Selection %s', anchor => {
    const pivot = selectionAnchors(keys)![anchor]
    const after = rotateSelectionAroundAnchor(keys, anchor, 37)!
    const c = Math.cos(37 * Math.PI / 180)
    const s = Math.sin(37 * Math.PI / 180)
    after.forEach((key, i) => {
      const original = keyWorldVertices(keys[i])
      keyWorldVertices(key).forEach((p, j) => {
        const dx = original[j].x - pivot.x
        const dy = original[j].y - pivot.y
        expect(pointsAlmostEqual(p, { x: pivot.x + dx * c - dy * s, y: pivot.y + dx * s + dy * c })).toBe(true)
      })
      expect(key.rotation).toBe(normalizeDegrees(keys[i].rotation + 37))
    })
    expect(distance(after[0].position, after[1].position)).toBeCloseTo(distance(keys[0].position, keys[1].position), 10)
    expect(anglesAlmostEqual(after[0].rotation - after[1].rotation, keys[0].rotation - keys[1].rotation)).toBe(true)
    expect(Math.abs(after[0].position.x / 0.05 - Math.round(after[0].position.x / 0.05))).toBeGreaterThan(1e-6)
    const individual = keys.map(key => rotateKeyAroundAnchor(key, anchor, 37))
    expect(after).not.toEqual(individual)
  })
  it('has no common anchor rotation for an empty selection', () => {
    expect(rotateSelectionAroundAnchor([], 'center', 20)).toBeUndefined()
    expect(rotateKeysAroundPivot([], { x: 0, y: 0 }, 20)).toEqual([])
  })
  it('never mutates nested inputs, selection arrays or pointer points', () => {
    const frozen = Object.freeze(keys.map(key => Object.freeze({ ...key, position: Object.freeze({ ...key.position }), shape: Object.freeze({ ...key.shape, primary: Object.freeze({ ...key.shape.primary }), ...(key.shape.secondary ? { secondary: Object.freeze({ ...key.shape.secondary }) } : {}) }) })))
    const before = structuredClone(frozen)
    const start = Object.freeze({ x: 1, y: 2 })
    const end = Object.freeze({ x: 2, y: 1 })
    rotateKeysIndividually(frozen, 'center', 'b', start, end)
    rotateSelectionAroundAnchor(frozen, 'top-right', -170)
    rotateKeysAroundPivot(frozen, start, 20)
    expect(frozen).toEqual(before)
    expect(start).toEqual({ x: 1, y: 2 })
    expect(end).toEqual({ x: 2, y: 1 })
  })
  it('preserves pairwise distances and relative angles (fast-check, fixed seed)', () => {
    const finite = (min: number, max: number) => fc.double({ min, max, noNaN: true, noDefaultInfinity: true })
    const point = fc.record({ x: finite(-1000, 1000), y: finite(-1000, 1000) })
    const geometry = fc.record({ position: point, rotation: finite(-1440, 1440), shape: fc.record({ primary: fc.record({ width: finite(0.1, 10), height: finite(0.1, 10) }), stepped: fc.constant(false) }) })
    fc.assert(fc.property(geometry, geometry, point, finite(-179.999999, 180), (a, b, pivot, delta) => {
      const before = [{ ...a, id: 'a' }, { ...b, id: 'b' }]
      const after = rotateKeysAroundPivot(before, pivot, delta)
      expect(Math.abs(distance(after[0].position, after[1].position) - distance(a.position, b.position))).toBeLessThanOrEqual(GEOMETRY_EPSILON)
      expect(anglesAlmostEqual(after[0].rotation - after[1].rotation, a.rotation - b.rotation)).toBe(true)
      after.forEach(key => {
        expect(key.rotation).toBeGreaterThanOrEqual(0)
        expect(key.rotation).toBeLessThan(360)
      })
    }), { seed: 20260909, numRuns: 1000 })
  })
})
