import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { pointsAlmostEqual, subtractPoints } from '../geometry/point'
import { keyAnchorWorld, rotateKeysIndividually } from '../geometry/rotation'
import { keyPrimaryWorldVertices, selectionAnchors } from '../geometry/selection'
import type { KeyGeometrySnapshot } from '../geometry/selection'
import { previewMove, previewRotation } from './preview'
import type { MovePreviewOptions } from './preview'

const keys: KeyGeometrySnapshot[] = [
  { id: 'a', position: { x: -2.07, y: 3.08 }, rotation: 15, shape: { primary: { width: 2, height: 1 }, stepped: false } },
  { id: 'b', position: { x: 0.03, y: -0.03 }, rotation: 350, shape: { primary: { width: 1.25, height: 2 }, secondary: { offsetX: -0.25, offsetY: 0, width: 1.5, height: 1 }, stepped: true } },
]
const pointerStart = { x: -1, y: 2 }
const pointerEnd = { x: -0.87, y: 1.87 }
const radians = (degrees: number) => degrees * Math.PI / 180
// The top-right vertex of each key is the nearest to the grid after the raw move: (1.391, -0.377) for b, (-0.008, 3.468) for a.
const topRightB = { x: 0.03 + 1.25 * Math.cos(radians(350)), y: -0.03 + 1.25 * Math.sin(radians(350)) }
const topRightA = { x: -2.07 + 2 * Math.cos(radians(15)), y: 3.08 + 2 * Math.sin(radians(15)) }
const options: MovePreviewOptions = { snapMode: 'grid', gridSpacing: { x: 0.125, y: 0.125 }, anchorKeyId: 'b' }

describe('Move preview (§8, §12.2)', () => {
  it.each([
    ['free', 0.13, -0.13], ['grid', 1.375 - topRightB.x, -0.375 - topRightB.y], ['relative-grid', 0.125, -0.125],
  ] as const)('%s applies one translation to all off-grid keys', (snapMode, x, y) => {
    const { geometry: after, snappedCorner } = previewMove(keys, pointerStart, pointerEnd, { ...options, snapMode })
    after.forEach((key, i) => {
      expect(pointsAlmostEqual(subtractPoints(key.position, keys[i].position), { x, y })).toBe(true)
      expect(key.rotation).toBe(keys[i].rotation)
      expect(key.shape).toBe(keys[i].shape)
      expect(key.id).toBe(keys[i].id)
    })
    expect(pointsAlmostEqual(subtractPoints(after[0].position, after[1].position), subtractPoints(keys[0].position, keys[1].position))).toBe(true)
    if (snapMode === 'grid') {
      expect(pointsAlmostEqual(snappedCorner!, { x: 1.375, y: -0.375 })).toBe(true)
      expect(pointsAlmostEqual(keyPrimaryWorldVertices(after[1])[1], snappedCorner!)).toBe(true)
      // Non-anchor A stays off grid; snapping it independently would break the pair.
      expect(Math.abs(after[0].position.x / 0.125 - Math.round(after[0].position.x / 0.125))).toBeGreaterThan(0.1)
    } else expect(snappedCorner).toBeUndefined()
  })
  it('uses the explicit Anchor Key rather than the first key', () => {
    const after = previewMove(keys, pointerStart, pointerEnd, { ...options, anchorKeyId: 'a' }).geometry
    expect(pointsAlmostEqual(keyPrimaryWorldVertices(after[0])[1], { x: 0, y: 3.5 })).toBe(true)
    expect(pointsAlmostEqual(subtractPoints(after[1].position, keys[1].position), { x: -topRightA.x, y: 3.5 - topRightA.y })).toBe(true)
    expect(after).not.toEqual(previewMove(keys, pointerStart, pointerEnd, options).geometry)
  })
  it.each(['free', 'grid', 'relative-grid'] as const)('rejects missing Anchor Key for %s, including empty targets', snapMode => {
    for (const targets of [keys, []]) {
      expect(() => previewMove(targets, pointerStart, pointerEnd, { ...options, snapMode, anchorKeyId: 'missing' })).toThrow(RangeError)
    }
  })
  it.each([0, 0.049, NaN, Infinity])('preserves the Snap API rejection of invalid grid %s', step => {
    expect(() => previewMove(keys, pointerStart, pointerEnd, { ...options, gridSpacing: { x: step, y: step } })).toThrow(RangeError)
  })
  it.each(['free', 'grid', 'relative-grid'] as const)('%s is independent of intermediate pointers', snapMode => {
    const fixedOptions = { ...options, snapMode }
    const direct = previewMove(keys, pointerStart, pointerEnd, fixedOptions)
    for (const current of [{ x: 10, y: -2 }, { x: -4, y: 3 }, pointerStart]) previewMove(keys, pointerStart, current, fixedOptions)
    expect(previewMove(keys, pointerStart, pointerEnd, fixedOptions)).toEqual(direct)
  })
  it('preserves pairwise relative positions under a shared translation (fast-check)', () => {
    const coordinate = fc.double({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true })
    const point = fc.record({ x: coordinate, y: coordinate })
    fc.assert(fc.property(point, point, point, point, fc.constantFrom('free', 'grid', 'relative-grid'), (a, b, start, end, snapMode) => {
      const before = [{ ...keys[0], position: a }, { ...keys[1], position: b }]
      const after = previewMove(before, start, end, { ...options, snapMode }).geometry
      expect(pointsAlmostEqual(subtractPoints(after[0].position, after[1].position), subtractPoints(a, b))).toBe(true)
      expect(pointsAlmostEqual(subtractPoints(after[0].position, a), subtractPoints(after[1].position, b))).toBe(true)
    }), { seed: 20260909, numRuns: 1000 })
  })
})

describe('Rotation previews reuse Phase 2 from fixed gesture-start inputs', () => {
  it.each(['single', 'selection'] as const)('%s uses a fixed World pivot and ignores intermediate paths', mode => {
    const targets = mode === 'single' ? [keys[1]] : keys
    const pivot = mode === 'single' ? keyAnchorWorld(keys[1], 'bottom-left') : selectionAnchors(keys)!.center
    const start = { x: pivot.x + 2, y: pivot.y }
    const end = { x: pivot.x, y: pivot.y + 2 }
    const direct = previewRotation(targets, start, end, pivot)
    for (const current of [{ x: pivot.x - 2, y: pivot.y }, { x: pivot.x, y: pivot.y - 2 }, pivot]) previewRotation(targets, start, current, pivot)
    expect(previewRotation(targets, start, end, pivot)).toEqual(direct)
    direct.forEach((key, i) => {
      const original = targets[i]
      expect(pointsAlmostEqual(key.position, { x: pivot.x - (original.position.y - pivot.y), y: pivot.y + (original.position.x - pivot.x) })).toBe(true)
      expect(key.rotation).toBe(mode === 'single' || i === 1 ? 80 : 105)
    })
    if (mode === 'single') expect(pointsAlmostEqual(keyAnchorWorld(direct[0], 'bottom-left'), pivot)).toBe(true)
    const atPivot = previewRotation(targets, start, pivot, pivot)
    atPivot.forEach((key, i) => expect(pointsAlmostEqual(key.position, targets[i].position)).toBe(true))
    expect(previewRotation(targets, start, pivot, pivot)).toEqual(atPivot)
  })
  it('uses the existing individual rotation API directly without preview state', () => {
    const pivot = keyAnchorWorld(keys[1], 'top-left')
    const start = { x: pivot.x + 1, y: pivot.y }
    const end = { x: pivot.x, y: pivot.y - 1 }
    const direct = rotateKeysIndividually(keys, 'top-left', 'b', start, end)
    for (const current of [{ x: 20, y: 5 }, pivot, { x: -10, y: 6 }]) rotateKeysIndividually(keys, 'top-left', 'b', start, current)
    expect(rotateKeysIndividually(keys, 'top-left', 'b', start, end)).toEqual(direct)
    expect(direct.map(key => key.rotation)).toEqual([285, 260])
    direct.forEach((key, i) => expect(pointsAlmostEqual(keyAnchorWorld(key, 'top-left'), keyAnchorWorld(keys[i], 'top-left'))).toBe(true))
  })
})

it('preview APIs do not mutate nested frozen snapshots, arrays, options or pointer inputs', () => {
  const frozen = Object.freeze(keys.map(key => Object.freeze({ ...key,
    position: Object.freeze({ ...key.position }),
    shape: Object.freeze({ ...key.shape, primary: Object.freeze({ ...key.shape.primary }), ...(key.shape.secondary ? { secondary: Object.freeze({ ...key.shape.secondary }) } : {}) }),
  })))
  const before = structuredClone(frozen)
  const start = Object.freeze({ ...pointerStart })
  const end = Object.freeze({ ...pointerEnd })
  const fixedOptions = Object.freeze({ ...options })
  for (const snapMode of ['free', 'grid', 'relative-grid'] as const) previewMove(frozen, start, end, { ...fixedOptions, snapMode })
  previewRotation(frozen, start, end, start)
  rotateKeysIndividually(frozen, 'center', 'b', start, end)
  expect(frozen).toEqual(before)
  expect(start).toEqual(pointerStart)
  expect(end).toEqual(pointerEnd)
  expect(fixedOptions).toEqual(options)
})
