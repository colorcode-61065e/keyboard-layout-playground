import { describe, expect, it } from 'vitest'
import { mmToU, uToMm } from '../../../core/units/measurement'
import { formatMeasurement, parseFiniteDraft, parseMeasurement } from './measurement'

describe('Inspector measurement boundary', () => {
  it.each([-1.137, 0, .05, .84, .89, 1.25, 1.1234567890123])('displays u without mutating Formal %s', value => {
    const formal = { value }
    expect(Number(formatMeasurement(formal.value, 'u'))).toBeCloseTo(value, 10)
    expect(formal.value).toBe(value)
  })

  it.each([-.9525, 0, .9525, 16.002, 16.9545, 19.05, 21.399999])('parses mm to Formal u and round-trips %s', mm => {
    const result = parseMeasurement(String(mm), 'mm')
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.valueU).toBe(mmToU(mm))
      expect(uToMm(result.valueU)).toBeCloseTo(mm, 12)
    }
  })

  it('keeps the exact 0.05u boundary utility behavior', () => {
    expect(formatMeasurement(.05, 'mm')).toBe('0.9525')
    expect(parseMeasurement('0.9525', 'mm')).toEqual({ ok: true, valueU: .05 })
  })

  it.each(['', ' ', 'NaN', 'Infinity', '-Infinity', 'abc'])('rejects non-finite draft %j', value => {
    expect(parseFiniteDraft(value)).toBeUndefined()
    expect(parseMeasurement(value, 'u').ok).toBe(false)
  })
})
