/** Screen-space/editor tokens, independent of Phase 8A artwork tokens. */
export const VIEWPORT_TOKENS = {
  defaultPixelsPerU: 64,
  minPixelsPerU: 8,
  maxPixelsPerU: 512,
  zoomFactor: 1.25,
  fitPaddingPx: 48,
  fitMaxPixelsPerU: 96,
  /** Grid dots closer than this on screen are thinned out, doubling the spacing as often as needed. */
  minRenderedGridSpacingPx: 8,
} as const
