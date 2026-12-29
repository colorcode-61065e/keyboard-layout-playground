import type { GridSpacing } from '../units/measurement'
import type { Point } from '../model/geometry'
import { addPoints, subtractPoints } from './point'
import type { Bounds } from './rect'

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

/**
 * How much nearer (in u) another edge or corner must be before it replaces the preferred one. Far above the
 * 0.000012u between a 17mm key (0.8924u) and four 4.25mm steps, which must not decide where the key stops, and
 * far below any difference that can be seen on the canvas.
 */
export const CORNER_SNAP_MARGIN_U = 0.001

export interface CornerSnap {
  /** Translation from the starting position, for every key that moves. */
  readonly translation: Point
  /** The corner that was put on the grid, after the translation (World). */
  readonly corner: Point
}

/**
 * For a rectangle whose sides follow the axes. X and Y are decided separately: the left or right edge, and the
 * top or bottom edge. Left and top win unless the other edge is nearer by the margin.
 */
export function snapAxisAlignedCorners(start: Bounds, rawDelta: Point, spacing: GridSpacing): CornerSnap {
  const preferred = snapTranslation({ x: start.minX, y: start.minY }, rawDelta, 'grid', spacing)
  const opposite = snapTranslation({ x: start.maxX, y: start.maxY }, rawDelta, 'grid', spacing)
  const oppositeWins = (axis: 'x' | 'y') =>
    Math.abs(opposite[axis] - rawDelta[axis]) <= Math.abs(preferred[axis] - rawDelta[axis]) - CORNER_SNAP_MARGIN_U
  const right = oppositeWins('x')
  const bottom = oppositeWins('y')
  const translation = { x: right ? opposite.x : preferred.x, y: bottom ? opposite.y : preferred.y }
  return { translation,
    corner: addPoints({ x: right ? start.maxX : start.minX, y: bottom ? start.maxY : start.minY }, translation) }
}

/** For any other angle: one vertex goes onto a grid point. The first wins unless another is nearer by the margin. */
export function snapRotatedCorners(startVertices: readonly Point[], rawDelta: Point, spacing: GridSpacing): CornerSnap {
  if (startVertices.length === 0) throw new RangeError('Expected at least one vertex')
  const [preferred, ...others] = startVertices.map(vertex => {
    const translation = snapTranslation(vertex, rawDelta, 'grid', spacing)
    return { translation, corner: addPoints(vertex, translation),
      distance: Math.hypot(translation.x - rawDelta.x, translation.y - rawDelta.y) }
  })
  let best = preferred
  for (const candidate of others) {
    if (candidate.distance <= preferred.distance - CORNER_SNAP_MARGIN_U && candidate.distance < best.distance) best = candidate
  }
  return { translation: best.translation, corner: best.corner }
}

/** Validate both axes at the API boundary, even when free movement does not snap. */
export function assertGridSpacing(spacing: GridSpacing): void {
  assertGridStep(spacing.x)
  assertGridStep(spacing.y)
}
