import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { almostEqual, anglesAlmostEqual, degreesToRadians, GEOMETRY_EPSILON, normalizeDegrees, radiansToDegrees } from './angle'
import { addPoints, pointsAlmostEqual, rotatePoint, subtractPoints } from './point'
import { localToWorld, worldToLocal } from './transform'

describe('angles and points', () => {
  it.each([[0, 0], [360, 0], [-360, 0], [-90, 270], [450, 90], [1080, 0], [15.25, 15.25]])('normalizes %s to %s', (input, expected) => {
    expect(normalizeDegrees(input)).toBe(expected)
  })
  it('preserves small positive angles and canonicalizes negative zero', () => {
    expect(normalizeDegrees(1e-14)).toBe(1e-14)
    expect(Object.is(normalizeDegrees(-0), -0)).toBe(false)
    expect(normalizeDegrees(-1e-14)).toBeLessThan(360)
  })
  it('converts degrees and radians', () => {
    expect(degreesToRadians(180)).toBe(Math.PI)
    expect(radiansToDegrees(-Math.PI / 2)).toBe(-90)
  })
  it('compares using epsilon without changing values', () => {
    expect(almostEqual(0, GEOMETRY_EPSILON)).toBe(true)
    expect(almostEqual(0, 2 * GEOMETRY_EPSILON)).toBe(false)
    expect(almostEqual(Infinity, Infinity)).toBe(false)
    expect(anglesAlmostEqual(0, 360)).toBe(true)
    expect(anglesAlmostEqual(-90, 270)).toBe(true)
    expect(anglesAlmostEqual(360 - GEOMETRY_EPSILON / 2, 0)).toBe(true)
    expect(anglesAlmostEqual(0, 0.01)).toBe(false)
    expect(pointsAlmostEqual({ x: 0, y: 0 }, { x: 0, y: 2e-9 })).toBe(false)
  })
  it('adds, subtracts and rotates plain points without mutation', () => {
    const a = Object.freeze({ x: 2, y: 3 })
    const b = Object.freeze({ x: -1, y: 4 })
    expect(addPoints(a, b)).toEqual({ x: 1, y: 7 })
    expect(subtractPoints(a, b)).toEqual({ x: 3, y: -1 })
    expect(pointsAlmostEqual(rotatePoint({ x: 1, y: 0 }, 90), { x: 0, y: 1 })).toBe(true)
  })
})

describe('Local / World transforms (§18.1)', () => {
  it.each([
    [0, 4, 6], [90, 1, 5], [180, 2, 2], [270, 5, 3], [-90, 5, 3], [450, 1, 5],
  ])('transforms at %s degrees', (rotation, x, y) => {
    const local = { x: 1, y: 2 }
    const position = { x: 3, y: 4 }
    expect(pointsAlmostEqual(localToWorld(local, position, rotation), { x, y })).toBe(true)
    expect(pointsAlmostEqual(worldToLocal({ x, y }, position, rotation), local)).toBe(true)
  })
  it('supports negative positions and does not snap or round', () => {
    expect(localToWorld({ x: 0, y: 0 }, { x: -2.123456789, y: -3 }, 15)).toEqual({ x: -2.123456789, y: -3 })
    expect(pointsAlmostEqual(localToWorld({ x: 1, y: 2 }, { x: -3, y: -4 }, 90), { x: -5, y: -3 })).toBe(true)
  })
  it('round-trips arbitrary local points (fast-check, fixed seed)', () => {
    // Bounded finite inputs keep cancellation error below the specified absolute epsilon.
    const coordinate = fc.double({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true })
    const point = fc.record({ x: coordinate, y: coordinate })
    const rotation = fc.double({ min: -1440, max: 1440, noNaN: true, noDefaultInfinity: true })
    fc.assert(fc.property(point, point, rotation, (local, position, angle) => {
      expect(pointsAlmostEqual(worldToLocal(localToWorld(local, position, angle), position, angle), local)).toBe(true)
    }), { seed: 20260909, numRuns: 1000 })
  })
})
