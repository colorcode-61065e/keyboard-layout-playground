import type { GridSpacing } from '../units/measurement'
import type { Point } from '../model/geometry'
import { addPoints, subtractPoints } from './point'

export type SnapMode = 'free' | 'grid' | 'relative-grid'

function requireFinite(value: number): void {
  if (!Number.isFinite(value)) throw new RangeError('Expected a finite number')
}

export function assertGridStep(step: number): void {
  if (!Number.isFinite(step) || step < 0.05) {
    throw new RangeError('step must be finite and >= 0.05')
  }
}

export function roundHalfAwayFromZero(value: number): number {
  requireFinite(value)
  const magnitude = Math.abs(value)
  const integer = Math.floor(magnitude)
  const rounded = integer + (magnitude - integer >= 0.5 ? 1 : 0)
  return rounded === 0 ? 0 : Math.sign(value) * rounded
}

export function snapScalar(value: number, step: number): number {
  assertGridStep(step)
  requireFinite(value)
  const quotient = value / step
  requireFinite(quotient)
  const magnitude = Math.abs(quotient)
  const midpoint = Math.floor(magnitude) + 0.5
  // Division can put a decimal tie (0.15 / 0.1) just below its midpoint.
  // Compensate only at machine precision, never with GEOMETRY_EPSILON.
  const tolerance = Number.EPSILON * Math.max(1, magnitude)
  // At quarter-grid precision or coarser, this tolerance can swallow genuine
  // non-ties (and eventually integers). Use ordinary rounding at that scale.
  const atMidpoint = tolerance < 0.25
    && Math.abs(magnitude - midpoint) <= tolerance
  const rounded = roundHalfAwayFromZero(atMidpoint ? Math.sign(quotient) * midpoint : quotient)
  const result = rounded * step
  requireFinite(result)
  return result === 0 ? 0 : result
}

export function snapPoint(point: Point, spacing: GridSpacing): Point {
  return { x: snapScalar(point.x, spacing.x), y: snapScalar(point.y, spacing.y) }
}

/** Returns translation from the starting position; does not mutate either input. */
export function snapTranslation(startPosition: Point, rawDelta: Point, mode: SnapMode, spacing: GridSpacing): Point {
  assertGridSpacing(spacing)
  for (const value of [startPosition.x, startPosition.y, rawDelta.x, rawDelta.y]) requireFinite(value)
  switch (mode) {
    case 'free': return { ...rawDelta }
    case 'relative-grid': return snapPoint(rawDelta, spacing)
    case 'grid': return subtractPoints(snapPoint(addPoints(startPosition, rawDelta), spacing), startPosition)
  }
}

/** Validate both axes at the API boundary, even when free movement does not snap. */
export function assertGridSpacing(spacing: GridSpacing): void {
  assertGridStep(spacing.x)
  assertGridStep(spacing.y)
}
