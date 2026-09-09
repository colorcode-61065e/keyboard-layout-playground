import { expect, it } from 'vitest'
import fc from 'fast-check'
import { parseTomlValues } from './parser'
import { inline, serializedRotation, serializeNumber, serializeString } from './serialize'

it.each([
  [1, '1'], [1.5, '1.5'], [1.234567, '1.234567'], [1.23456789, '1.234568'],
  [-0, '0'], [0.000001, '0.000001'], [0.0000004, '0'], [-0.0000004, '0'],
  [359.9999999, '360'], [10, '10'], [1000000, '1000000'],
  [1e20, '100000000000000000000.0'], [1e21, '1e+21'], [1e100, '1e+100'],
] as const)('serializes canonical number %s as %s', (value, expected) => {
  expect(serializeNumber(value)).toBe(expected)
  expect(Number(parseTomlValues(`value = ${expected}`).value)).toBe(Number(expected))
})
it.each([Infinity, -Infinity, NaN])('rejects non-finite number %s', value => {
  expect(() => serializeNumber(value)).toThrow(RangeError)
})
it.each([[359.9999999, '0'], [-10, '350'], [360, '0'], [720, '0'], [10, '10']] as const)('normalizes rotation after rounding: %s', (value, expected) => {
  expect(serializedRotation(value)).toBe(expected)
})
it.each(['"quoted"', '\\path\\', 'a\nb\r\nc\t', '日本語 ◆ 😀', '\b\f', '\u0000\u0001\u001f\u007f', '\u0085\u2028\u2029', "'''\"\"\""])('round-trips TOML 1.0 basic strings: %j', value => {
  expect(parseTomlValues(`value = ${serializeString(value)}`).value).toBe(value)
})
it('round-trips every ASCII control character', () => {
  for (let code = 0; code <= 0x7f; code++) {
    const value = String.fromCodePoint(code)
    expect(parseTomlValues(`value = ${serializeString(value)}`).value).toBe(value)
  }
})
it.each(['\ud800', '\udfff', 'a\ud800b'])('rejects unpaired surrogates without silent replacement', value => {
  expect(() => serializeString(value)).toThrow(RangeError)
})
it('quotes table keys when bare keys would be ambiguous', () => {
  expect(parseTomlValues(`value = ${inline([['a.b"\\\n', 'true']])}`).value).toEqual({ 'a.b"\\\n': true })
})
it('property: Unicode scalar strings survive TOML escaping exactly', () => {
  const scalar = fc.oneof(fc.integer({ min: 0, max: 0xd7ff }), fc.integer({ min: 0xe000, max: 0x10ffff }))
  fc.assert(fc.property(fc.array(scalar, { maxLength: 80 }), codes => {
    const value = String.fromCodePoint(...codes)
    expect(parseTomlValues(`value = ${serializeString(value)}`).value).toBe(value)
  }))
})
