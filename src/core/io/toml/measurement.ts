import { mmToU, uToMm } from '../../units/measurement'
import type { GridSpacing, MeasurementUnit } from '../../units/measurement'
import { serializeNumber } from './number'

/** TOML v1 permits only ordinary positive decimal millimetres, never whitespace/exponents. */
export function parseMillimetres(value: string): number | undefined {
  if (!/^[0-9]+(?:\.[0-9]+)?mm$/.test(value)) return undefined
  const mm = Number(value.slice(0, -2))
  const u = mmToU(mm)
  return Number.isFinite(mm) && mm > 0 && u > 0 ? u : undefined
}
/** The same with zero and a minus sign, for how far something is moved. */
export function parseSignedMillimetres(value: string): number | undefined {
  if (!/^-?[0-9]+(?:\.[0-9]+)?mm$/.test(value)) return undefined
  const mm = Number(value.slice(0, -2))
  return Number.isFinite(mm) ? mmToU(mm) + 0 : undefined
}
export type SpacingLiteral = number | string | [number, number] | [string, string]
export function spacingInU(value: SpacingLiteral = 0.25): GridSpacing {
  const axes = Array.isArray(value) ? value : [value, value]
  const convert = (v: number | string) => typeof v === 'number' ? v : parseMillimetres(v)!
  return { x: convert(axes[0]), y: convert(axes[1]) }
}
export function spacingUnit(value: SpacingLiteral | undefined): MeasurementUnit {
  return typeof (Array.isArray(value) ? value[0] : value) === 'string' ? 'mm' : 'u'
}
/** The numeric projection depends on the emitted unit, not on the display unit of geometry. */
export function measurementNumber(value: number, unit: MeasurementUnit): string {
  const numeric = serializeNumber(unit === 'mm' ? uToMm(value) : value)
  if (unit === 'u') return numeric
  // mm grammar excludes exponents even when the finite magnitude is very large.
  const [coefficient, exponent] = numeric.split('e+')
  if (exponent === undefined) return numeric.replace(/\.0$/, '')
  const digits = coefficient.replace('.', '')
  return digits + '0'.repeat(Number(exponent) + 1 - digits.length)
}
export function projectMeasurement(value: number, unit: MeasurementUnit): number {
  const numeric = Number(measurementNumber(value, unit))
  return unit === 'mm' ? mmToU(numeric) : numeric
}
export function serializeMeasurement(value: number, unit: MeasurementUnit): string {
  const numeric = measurementNumber(value, unit)
  if (unit === 'mm' && !(Number(numeric) > 0)) throw new RangeError('Millimetres must remain positive at canonical precision')
  return unit === 'mm' ? '"' + numeric + 'mm"' : numeric
}
export function serializeSignedMillimetres(value: number): string {
  const numeric = measurementNumber(Math.abs(value), 'mm')
  return `"${value < 0 && numeric !== '0' ? '-' : ''}${numeric}mm"`
}
export function serializeSpacing(spacing: GridSpacing, unit: MeasurementUnit): string {
  const x = serializeMeasurement(spacing.x, unit), y = serializeMeasurement(spacing.y, unit)
  return x === y ? x : '[' + x + ', ' + y + ']'
}
