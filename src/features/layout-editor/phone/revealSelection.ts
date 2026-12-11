/**
 * How far (in CSS px) to move the view up so a selection hidden by the phone's detail sheet shows above it.
 * All values are canvas-local y: the selection's top and bottom, and the band left visible between the
 * controls floating at the top of the canvas and the sheet. 0 means the selection already shows: the view
 * stays put. The top of the selection never goes above the band, so a selection taller than the band keeps
 * its top in view.
 */
export function selectionRevealShift({ top, bottom, visibleTop, visibleBottom }: {
  top: number; bottom: number; visibleTop: number; visibleBottom: number
}): number {
  if (!(bottom > visibleBottom)) return 0
  return Math.max(0, Math.min(bottom - visibleBottom, top - visibleTop))
}

/** Ease-out for the reveal animation, 0..1 → 0..1. */
export const easeOutCubic = (t: number) => 1 - (1 - t) ** 3
