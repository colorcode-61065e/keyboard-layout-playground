import { describe, expect, it } from 'vitest'
import { addPoints } from './point'
import { assertGridStep, roundHalfAwayFromZero, snapPoint, snapScalar, snapTranslation } from './snap'

describe('half-away-from-zero (§18.5)', () => {
  it.each([[0, 0], [1.2, 1], [-1.2, -1], [1.8, 2], [-1.8, -2], [0.5, 1], [-0.5, -1], [2.5, 3], [-2.5, -3]])('rounds %s to %s', (value, expected) => {
    expect(roundHalfAwayFromZero(value)).toBe(expected)
  })
  it('does not round an exactly represented value below a tie upward', () => {
    expect(roundHalfAwayFromZero(0.5 - Number.EPSILON / 4)).toBe(0)
    expect(roundHalfAwayFromZero(-(0.5 - Number.EPSILON / 4))).toBe(0)
    expect(roundHalfAwayFromZero(Number.MAX_SAFE_INTEGER)).toBe(Number.MAX_SAFE_INTEGER)
  })
  it.each([[0.12, 0.1], [-0.12, -0.1], [0.05, 0.1], [-0.05, -0.1], [0.15, 0.2], [-0.15, -0.2], [0.35, 0.4], [-0.35, -0.4]])('snaps %s on a decimal grid to %s', (value, expected) => {
    expect(snapScalar(value, 0.1)).toBeCloseTo(expected, 12)
  })
  it('handles arithmetic ties while preserving distinguishable non-ties', () => {
    expect(0.15 / 0.1).toBeLessThan(1.5)
    expect(snapScalar(0.3 - 0.15, 0.1)).toBeCloseTo(0.2, 12)
    expect(snapScalar(0.15 - 1e-12, 0.1)).toBeCloseTo(0.1, 12)
    expect(snapScalar(-0.15 + 1e-12, 0.1)).toBeCloseTo(-0.1, 12)
    expect(snapScalar(0.15 + 1e-12, 0.1)).toBeCloseTo(0.2, 12)
  })
  it('accepts the minimum grid and non-0.05-multiple grids', () => {
    expect(() => assertGridStep(0.05)).not.toThrow()
    expect(snapScalar(0.1875, 0.125)).toBe(0.25)
    expect(snapScalar(-0.1875, 0.125)).toBe(-0.25)
    expect(snapPoint({ x: 0.14, y: -0.19 }, { x: 0.125, y: 0.125 })).toEqual({ x: 0.125, y: -0.25 })
  })
  it.each([1, -1])('preserves large grid points and rounds large non-ties, sign %s', sign => {
    expect(snapScalar(sign * 2 ** 51, 1)).toBe(sign * 2 ** 51)
    expect(snapScalar(sign * (2 ** 50 + 0.25), 1)).toBe(sign * 2 ** 50)
    expect(snapScalar(sign * (2 ** 50 + 0.5), 1)).toBe(sign * (2 ** 50 + 1))
    expect(snapScalar(sign * (2 ** 50 + 0.75), 1)).toBe(sign * (2 ** 50 + 1))
  })
  it.each([0.049, 0, -1, NaN, Infinity, -Infinity])('rejects invalid grid %s in every entry point', grid => {
    expect(() => assertGridStep(grid)).toThrow(RangeError)
    expect(() => snapScalar(1, grid)).toThrow(RangeError)
    expect(() => snapPoint({ x: 0, y: 0 }, { x: grid, y: grid })).toThrow(RangeError)
    for (const mode of ['free', 'grid', 'relative-grid'] as const) {
      expect(() => snapTranslation({ x: 0, y: 0 }, { x: 1, y: 1 }, mode, { x: grid, y: grid })).toThrow(RangeError)
    }
  })
  it.each([NaN, Infinity, -Infinity])('rejects non-finite input %s', value => {
    expect(() => roundHalfAwayFromZero(value)).toThrow(RangeError)
    expect(() => snapScalar(value, 0.25)).toThrow(RangeError)
    expect(() => snapPoint({ x: 0, y: value }, { x: 0.25, y: 0.25 })).toThrow(RangeError)
    expect(() => snapTranslation({ x: value, y: 0 }, { x: 0, y: 0 }, 'free', { x: 0.25, y: 0.25 })).toThrow(RangeError)
    expect(() => snapTranslation({ x: 0, y: 0 }, { x: 0, y: value }, 'free', { x: 0.25, y: 0.25 })).toThrow(RangeError)
  })
})

describe('single-key movement', () => {
  const start = Object.freeze({ x: 0.03, y: -0.03 })
  const delta = Object.freeze({ x: 0.13, y: -0.13 })
  it('free preserves the raw translation exactly', () => {
    expect(snapTranslation(start, delta, 'free', { x: 0.1, y: 0.1 })).toEqual(delta)
    const precise = { x: 0.123456789123, y: -0.234567891234 }
    expect(snapTranslation(start, precise, 'free', { x: 0.1, y: 0.1 })).toEqual(precise)
  })
  it('grid snaps the absolute destination', () => {
    const applied = snapTranslation(start, delta, 'grid', { x: 0.1, y: 0.1 })
    expect(applied.x).toBeCloseTo(0.17, 12)
    expect(applied.y).toBeCloseTo(-0.17, 12)
  })
  it('relative-grid preserves an off-grid starting offset', () => {
    const applied = snapTranslation(start, delta, 'relative-grid', { x: 0.1, y: 0.1 })
    expect(applied).toEqual({ x: 0.1, y: -0.1 })
    expect(addPoints(start, applied)).toEqual({ x: 0.13, y: -0.13 })
  })
})
