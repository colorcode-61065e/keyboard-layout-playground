import { mmToU, uToMm } from '../../../core/units/measurement'
import type { MeasurementUnit } from '../../../core/units/measurement'

export type ParsedMeasurement = { readonly ok: true; readonly valueU: number }
  | { readonly ok: false; readonly message: string }

/** Display rounding is presentation-only and is never written back without a dirty commit. */
export function formatInspectorNumber(value: number): string {
  if (!Number.isFinite(value)) return String(value)
  const rounded = Number(value.toFixed(10))
  return Object.is(rounded, -0) ? '0' : String(rounded)
}

export function formatMeasurement(valueU: number, unit: MeasurementUnit): string {
  return formatInspectorNumber(unit === 'mm' ? uToMm(valueU) : valueU)
}

export function parseFiniteDraft(value: string): number | undefined {
  if (value.trim() === '') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

export function parseMeasurement(value: string, unit: MeasurementUnit): ParsedMeasurement {
  const parsed = parseFiniteDraft(value)
  if (parsed === undefined) return { ok: false, message: 'Enter a finite number.' }
  const valueU = unit === 'mm' ? mmToU(parsed) : parsed
  return Number.isFinite(valueU) ? { ok: true, valueU } : { ok: false, message: 'Enter a finite number.' }
}

/** A rotation shown from -180° to 180°; stored rotations stay 0–360°, as setAbsoluteRotation normalizes them. */
export function signedDegrees(degrees: number): number {
  return degrees > 180 ? degrees - 360 : degrees
}
