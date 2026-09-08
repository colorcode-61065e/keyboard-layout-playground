export const GEOMETRY_EPSILON = 1e-9

export function almostEqual(a: number, b: number, epsilon = GEOMETRY_EPSILON): boolean {
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= epsilon
}

export function degreesToRadians(degrees: number): number {
  return degrees * (Math.PI / 180)
}

export function radiansToDegrees(radians: number): number {
  return radians * (180 / Math.PI)
}

export function normalizeDegrees(angle: number): number {
  const remainder = angle % 360
  // Avoid adding 360 to positive angles: that loses precision for small angles.
  const normalized = remainder < 0 ? remainder + 360 : remainder
  return normalized === 0 || normalized === 360 ? 0 : normalized
}

export function anglesAlmostEqual(a: number, b: number, epsilon = GEOMETRY_EPSILON): boolean {
  const difference = Math.abs(normalizeDegrees(a) - normalizeDegrees(b))
  return almostEqual(Math.min(difference, 360 - difference), 0, epsilon)
}

/** Canonical signed angle in (-180, 180], with an exact half-turn represented as +180. */
export function shortestAngleDegrees(angle: number): number {
  const normalized = normalizeDegrees(angle)
  return normalized > 180 ? normalized - 360 : normalized
}
