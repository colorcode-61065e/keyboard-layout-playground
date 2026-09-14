import { describe, expect, it } from 'vitest'
import type { Point } from '../model/geometry'
import { GEOMETRY_EPSILON } from './angle'
import { pointsAlmostEqual } from './point'
import { boundsAnchors } from './rect'
import type { Anchor } from './rect'
import { resizePrimary } from './resize'
import type { ResizeHandle } from './resize'
import type { KeyGeometrySnapshot } from './selection'
import { localToWorld } from './transform'

const start: KeyGeometrySnapshot = {
  id: 'a', position: { x: -3, y: -4 }, rotation: 0,
  shape: { primary: { width: 2, height: 3 }, stepped: false },
}
// Expected results are independent of the resize implementation. Edge cases check
// both endpoints and midpoint of the entire fixed edge, not just one pivot.
const cases: { handle: ResizeHandle; pointer: Point; width: number; height: number; shift: Point; fixed: Anchor[] }[] = [
  { handle: 'top-left', pointer: { x: -1, y: -2 }, width: 3, height: 5, shift: { x: -1, y: -2 }, fixed: ['bottom-right'] },
  { handle: 'top', pointer: { x: 99, y: -2 }, width: 2, height: 5, shift: { x: 0, y: -2 }, fixed: ['bottom-left', 'bottom-center', 'bottom-right'] },
  { handle: 'top-right', pointer: { x: 4, y: -2 }, width: 4, height: 5, shift: { x: 0, y: -2 }, fixed: ['bottom-left'] },
  { handle: 'right', pointer: { x: 4, y: 99 }, width: 4, height: 3, shift: { x: 0, y: 0 }, fixed: ['top-left', 'center-left', 'bottom-left'] },
  { handle: 'bottom-right', pointer: { x: 4, y: 5 }, width: 4, height: 5, shift: { x: 0, y: 0 }, fixed: ['top-left'] },
  { handle: 'bottom', pointer: { x: 99, y: 5 }, width: 2, height: 5, shift: { x: 0, y: 0 }, fixed: ['top-left', 'top-center', 'top-right'] },
  { handle: 'bottom-left', pointer: { x: -1, y: 5 }, width: 3, height: 5, shift: { x: -1, y: 0 }, fixed: ['top-right'] },
  { handle: 'left', pointer: { x: -1, y: 99 }, width: 3, height: 3, shift: { x: -1, y: 0 }, fixed: ['top-right', 'center-right', 'bottom-right'] },
]
function primaryAnchor(key: KeyGeometrySnapshot, anchor: Anchor): Point {
  const { width, height } = key.shape.primary
  return localToWorld(boundsAnchors({ minX: 0, minY: 0, maxX: width, maxY: height })[anchor], key.position, key.rotation)
}

describe.each([0, 15, 45, 90])('Primary resize at %s degrees (§10.3)', rotation => {
  it.each(cases)('$handle changes local dimensions and keeps the opposite edge/corner fixed', test => {
    const key = { ...start, rotation }
    const radians = rotation * Math.PI / 180
    const c = Math.cos(radians)
    const s = Math.sin(radians)
    // Build the World pointer and expected origin independently of transform helpers.
    const pointer = { x: -3 + test.pointer.x * c - test.pointer.y * s, y: -4 + test.pointer.x * s + test.pointer.y * c }
    const result = resizePrimary(key, test.handle, pointer)
    expect(result.valid).toBe(true)
    if (!result.valid) throw new Error('Expected valid resize')
    const after = result.geometry
    expect(after.shape.primary.width).toBeCloseTo(test.width, 10)
    expect(after.shape.primary.height).toBeCloseTo(test.height, 10)
    expect(pointsAlmostEqual(after.position, { x: -3 + test.shift.x * c - test.shift.y * s, y: -4 + test.shift.x * s + test.shift.y * c })).toBe(true)
    expect(after.rotation).toBe(rotation)
    for (const anchor of test.fixed) expect(pointsAlmostEqual(primaryAnchor(key, anchor), primaryAnchor(after, anchor))).toBe(true)
  })
})

describe('Secondary and precision', () => {
  it.each(cases)('preserves all Secondary attributes and stepped with $handle on ISO Enter', test => {
    const key: KeyGeometrySnapshot = { ...start, rotation: 15, shape: {
      primary: { width: 1.25, height: 2 }, secondary: { offsetX: -0.25, offsetY: 0, width: 1.5, height: 1 }, stepped: true,
    } }
    const result = resizePrimary(key, test.handle, localToWorld(test.pointer, key.position, key.rotation))
    if (!result.valid) throw new Error('Expected valid ISO resize')
    expect(result.geometry.shape.secondary).toEqual({ offsetX: -0.25, offsetY: 0, width: 1.5, height: 1 })
    expect(result.geometry.shape.stepped).toBe(true)
    expect(result.geometry.rotation).toBe(15)
    for (const anchor of test.fixed) expect(pointsAlmostEqual(primaryAnchor(key, anchor), primaryAnchor(result.geometry, anchor))).toBe(true)
    expect(result.geometry.shape.primary).not.toEqual(key.shape.primary)
  })
  it('preserves small positive dimensions without epsilon clamping or grid snapping', () => {
    const key = { ...start, position: { x: 0, y: 0 } }
    const result = resizePrimary(key, 'bottom-right', { x: GEOMETRY_EPSILON / 2, y: 0.123456789123 })
    expect(result).toEqual({ valid: true, geometry: { ...key, shape: { ...key.shape, primary: { width: GEOMETRY_EPSILON / 2, height: 0.123456789123 } } } })
  })
})

describe('invalid candidates and stateless recovery', () => {
  it.each([
    ['right', 0, 1], ['right', -1, 1], ['left', 2, 1], ['left', 3, 1],
    ['bottom', 1, 0], ['bottom', 1, -1], ['top', 1, 3], ['top', 1, 4],
    ['top-left', 2, -1], ['top-right', 0, -1], ['bottom-left', -1, 0], ['bottom-right', 1, 0],
  ] as const)('rejects %s at local (%s, %s), returning no geometry', (handle, x, y) => {
    expect(resizePrimary(start, handle, { x: x - 3, y: y - 4 })).toEqual({ valid: false })
  })
  it.each([NaN, Infinity, -Infinity])('rejects non-finite World pointer %s in either coordinate for every handle', value => {
    for (const { handle } of cases) {
      expect(resizePrimary(start, handle, { x: value, y: 0 })).toEqual({ valid: false })
      expect(resizePrimary(start, handle, { x: 0, y: value })).toEqual({ valid: false })
    }
  })
  it('rejects arithmetic overflow from finite inputs', () => {
    const key = { ...start, position: { x: -Number.MAX_VALUE, y: 0 } }
    expect(resizePrimary(key, 'right', { x: Number.MAX_VALUE, y: 1 })).toEqual({ valid: false })
    const wide = { ...start, position: { x: 0, y: 0 }, shape: { ...start.shape, primary: { width: Number.MAX_VALUE, height: 1 } } }
    expect(resizePrimary(wide, 'left', { x: -Number.MAX_VALUE, y: 0 })).toEqual({ valid: false })
  })
  it.each(cases)('recomputes $handle from start after valid and invalid intermediate pointers', ({ handle, pointer }) => {
    const key = { ...start, rotation: 15 }
    const end = localToWorld(pointer, key.position, key.rotation)
    const direct = resizePrimary(key, handle, end)
    expect(resizePrimary(key, handle, localToWorld({ x: 1, y: 1 }, key.position, key.rotation)).valid).toBe(true)
    expect(resizePrimary(key, handle, { x: NaN, y: 0 })).toEqual({ valid: false })
    expect(resizePrimary(key, handle, end)).toEqual(direct)
    // An invalid endpoint remains invalid even after the last successful preview.
    expect(resizePrimary(key, handle, { x: Infinity, y: 0 })).toEqual({ valid: false })
  })
  it('does not mutate a deeply frozen start snapshot, shape, secondary or pointer', () => {
    const key = Object.freeze({ ...start, shape: Object.freeze({ primary: Object.freeze({ width: 1.25, height: 2 }), secondary: Object.freeze({ offsetX: -0.25, offsetY: 0, width: 1.5, height: 1 }), stepped: true }), position: Object.freeze({ ...start.position }) })
    const before = structuredClone(key)
    for (const { handle, pointer } of cases) {
      const world = Object.freeze(localToWorld(pointer, key.position, key.rotation))
      const result = resizePrimary(key, handle, world)
      expect(result.valid).toBe(true)
      if (result.valid) {
        expect(result.geometry).not.toBe(key)
        expect(result.geometry.shape).not.toBe(key.shape)
        expect(result.geometry.shape.primary).not.toBe(key.shape.primary)
      }
    }
    expect(key).toEqual(before)
  })
})
