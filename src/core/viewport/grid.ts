import type { GridSpacing } from '../model/layout'
import { VIEWPORT_TOKENS } from './tokens'
import { clampPixelsPerU } from './viewport'

/** Valid model spacing in u; rendering never changes snap spacing. */
export function computeRenderedGridSpacing(spacing: GridSpacing, pixelsPerU: number) {
  const smallestPx = Math.min(spacing.x, spacing.y) * clampPixelsPerU(pixelsPerU)
  if (!Number.isFinite(spacing.x) || !Number.isFinite(spacing.y) || Math.min(spacing.x, spacing.y) < .05) {
    throw new RangeError('Grid spacing must be finite and at least 0.05u on both axes')
  }
  const multiplier = 2 ** Math.max(0, Math.ceil(Math.log2(VIEWPORT_TOKENS.minRenderedGridSpacingPx / smallestPx)))
  return { x: spacing.x * multiplier, y: spacing.y * multiplier, multiplier }
}
/** Effective Phase 8A background is a resolved six-digit hex color. */
export function gridColor(background: string): string {
  const rgb = [1, 3, 5].map(offset => parseInt(background.slice(offset, offset + 2), 16))
  return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2] < 128 ? '#FFFFFF' : '#000000'
}
