import { expect, it } from 'vitest'
import fc from 'fast-check'
import { MM_PER_U, mmToU, uToMm } from './measurement'

it.each([19.05, 16, 17, 17.5, 18])('converts %s mm without quantizing formal u', mm => {
  expect(MM_PER_U).toBe(19.05)
  expect(mmToU(mm)).toBeCloseTo(mm / MM_PER_U, 15)
  expect(uToMm(mmToU(mm))).toBeCloseTo(mm, 12)
})
it('defines one u as 19.05 mm', () => {
  expect(mmToU(19.05)).toBe(1)
  expect(uToMm(1)).toBe(19.05)
})
it('property: practical positive millimetres round-trip at machine precision', () => {
  fc.assert(fc.property(fc.double({ min: 0.001, max: 10000, noNaN: true, noDefaultInfinity: true }), mm => {
    expect(Math.abs(uToMm(mmToU(mm)) - mm)).toBeLessThanOrEqual(Number.EPSILON * mm * 2)
  }), { seed: 20260910, numRuns: 500 })
})

it('preserves the exact minimum grid conversion without a clamp', () => {
  expect(uToMm(.05)).toBe(.9525)
  expect(mmToU(.9525)).toBe(.05)
  expect(mmToU(uToMm(.05))).toBe(.05)
  expect(mmToU(.9524)).toBeLessThan(.05)
  expect(mmToU(.9525 - Number.EPSILON)).toBeLessThan(.05)
})
it('avoids intermediate overflow when the converted result is finite', () => {
  expect(Number.isFinite(mmToU(Number.MAX_VALUE))).toBe(true)
  expect(mmToU(Number.MAX_VALUE) / (Number.MAX_VALUE / MM_PER_U)).toBeCloseTo(1, 14)
  expect(Number.isFinite(uToMm(1e306))).toBe(true)
  expect(uToMm(1e306) / (1e306 * MM_PER_U)).toBeCloseTo(1, 14)
})
it('property: canonical six-decimal mm stays stable across unit conversion', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 1000000000 }), microMm => {
    const mm = microMm / 1e6
    expect(uToMm(mmToU(mm)).toFixed(6)).toBe(mm.toFixed(6))
  }), { seed: 20260910, numRuns: 500 })
})
