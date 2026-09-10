/** Exact decimal definition, kept only at the common unit boundary. */
const MM_PER_U_NUMERATOR = 381
const MM_PER_U_DENOMINATOR = 20
export const MM_PER_U = MM_PER_U_NUMERATOR / MM_PER_U_DENOMINATOR
/** Formal geometry always uses u. Units describe input/output preferences only. */
export type MeasurementUnit = 'u' | 'mm'
export interface GridSpacing { x: number; y: number }
export function mmToU(mm: number): number {
  const scaled = mm * MM_PER_U_DENOMINATOR
  // Multiply first to preserve decimal boundaries such as 0.9525mm = 0.05u.
  // Divide first only if the intermediate product overflows for a finite input.
  return Number.isFinite(mm) && !Number.isFinite(scaled)
    ? (mm / MM_PER_U_NUMERATOR) * MM_PER_U_DENOMINATOR
    : scaled / MM_PER_U_NUMERATOR
}
export function uToMm(u: number): number {
  const scaled = u * MM_PER_U_NUMERATOR
  return Number.isFinite(u) && !Number.isFinite(scaled)
    ? (u / MM_PER_U_DENOMINATOR) * MM_PER_U_NUMERATOR
    : scaled / MM_PER_U_DENOMINATOR
}
