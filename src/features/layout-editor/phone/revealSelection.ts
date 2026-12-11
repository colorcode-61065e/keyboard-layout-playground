/**
 * How far (in CSS px) to move the view so a selection hidden by what covers the phone canvas shows between
 * them. All values are canvas-local y: the selection's top and bottom, and the band left visible between
 * the controls floating at the top of the canvas (the switch, and the fine controls when open) and what
 * covers the bottom (the detail sheet, or the toolbar). A positive value moves the view up, a negative
 * one down, and 0 means the selection already shows: the view stays put. The top of the selection is kept
 * in view first, so a selection taller than the band is never pushed above it.
 */
export function selectionRevealShift({ top, bottom, visibleTop, visibleBottom }: {
  top: number; bottom: number; visibleTop: number; visibleBottom: number
}): number {
  if (bottom > visibleBottom) return Math.max(0, Math.min(bottom - visibleBottom, top - visibleTop))
  if (top < visibleTop) return -Math.max(0, Math.min(visibleTop - top, visibleBottom - bottom))
  return 0
}

/** Ease-out for the reveal animation, 0..1 → 0..1. */
export const easeOutCubic = (t: number) => 1 - (1 - t) ** 3
