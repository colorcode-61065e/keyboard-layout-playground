import { VIEWPORT_TOKENS } from '../../core/viewport/tokens'

export interface PreviewSize { readonly width: number; readonly height: number }
export interface PreviewBounds { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number }
export interface PreviewView {
  /** The visible area in u: the whole frame, so the grid can fill it. */
  readonly viewBox: { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
  readonly pixelsPerU: number
}

/** Room left around the keys, in u. */
export const PREVIEW_PADDING = .3
/** The frame's inner margin, in CSS pixels. The status line sits in the top margin. */
export const PREVIEW_INSET = { top: 40, right: 16, bottom: 16, left: 16 } as const

/**
 * One rule for every layout, with or without keys: the area to show holds the origin and the keys
 * with PREVIEW_PADDING. Its top-left goes to the inset's top-left, and it is drawn at 1u = 64px
 * unless that would not fit inside the inset; it is never enlarged past 64px.
 *
 * With no key left of or above the origin, the top-left is the origin itself, so the origin stays
 * where it is as keys are added. The inset already leaves room there, so padding is only added on
 * a side where keys reach past the origin.
 */
export function computePreviewView(keys: PreviewBounds | undefined, frame: PreviewSize): PreviewView {
  const minX = keys !== undefined && keys.minX < 0 ? keys.minX - PREVIEW_PADDING : 0
  const minY = keys !== undefined && keys.minY < 0 ? keys.minY - PREVIEW_PADDING : 0
  const maxX = keys === undefined ? 0 : Math.max(0, keys.maxX + PREVIEW_PADDING)
  const maxY = keys === undefined ? 0 : Math.max(0, keys.maxY + PREVIEW_PADDING)
  const innerWidth = Math.max(1, frame.width - PREVIEW_INSET.left - PREVIEW_INSET.right)
  const innerHeight = Math.max(1, frame.height - PREVIEW_INSET.top - PREVIEW_INSET.bottom)
  // An empty extent fits at any scale: dividing by zero gives Infinity, and the 64px cap wins.
  const pixelsPerU = Math.min(VIEWPORT_TOKENS.defaultPixelsPerU, innerWidth / (maxX - minX), innerHeight / (maxY - minY))
  return {
    viewBox: {
      x: minX - PREVIEW_INSET.left / pixelsPerU,
      y: minY - PREVIEW_INSET.top / pixelsPerU,
      width: frame.width / pixelsPerU,
      height: frame.height / pixelsPerU,
    },
    pixelsPerU,
  }
}
