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
/**
 * How far a grid dot's luma sits from the background's, out of 255. 110 keeps the dots at a contrast ratio of at
 * least 3:1 on both default backgrounds: about 3.5:1 on the Playground's #E8E8E8 and 3.2:1 on the #FDFDFE of the TOML
 * editor and the guide.
 */
export const GRID_DOT_CONTRAST = 110

/**
 * The colour and opacity of a grid dot on `background`: black on a light background and white on a dark one, with
 * the opacity chosen so the dot ends up GRID_DOT_CONTRAST luma steps from the background. A fixed opacity would fade
 * the dots on white and on near-black. The opacity stops at .6, so on a mid-tone background (luma about 72 to 183) the
 * dot stays closer than that. `background` is a resolved six-digit hex colour.
 */
export function gridDotStyle(background: string): { color: string; opacity: number } {
  const rgb = [1, 3, 5].map(offset => parseInt(background.slice(offset, offset + 2), 16))
  const luma = .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2]
  const light = luma >= 128
  const room = light ? luma : 255 - luma
  return { color: light ? '#000000' : '#FFFFFF', opacity: Math.min(.6, GRID_DOT_CONTRAST / room) }
}

/**
 * A grid dot's radius in screen pixels. On a dense screen (a phone) 1.25px draws a crisp dot; on a 1x screen a dot
 * that small antialiases into a faint smudge, so it gets 1.5px to read the same.
 */
export function gridDotRadiusPx(devicePixelRatio: number): number {
  return devicePixelRatio >= 2 ? 1.25 : 1.5
}
