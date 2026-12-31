/**
 * Where a text has its alphabetic baseline when its line is to be centred on a y, or to hang from one.
 *
 * SVG has dominant-baseline="central" and "hanging" for this, but WebKit works them out in whole units of the SVG:
 * with sizes in u, most below 1, a legend moved up by half its height, or down by a whole unit. So the baseline is
 * computed here from what the font says, and written as the y of the text.
 *
 * It is the baseline Chromium and Firefox gave the two attributes, to the pixel. Both draw a text on a whole row of
 * pixels, so half a pixel here can move a whole legend by one: that is why their rounding is repeated.
 */
export interface FontVerticalMetrics {
  /** What the font reaches above and below its baseline, as browsers read it from the file, relative to the font size. */
  readonly ascentEm: number
  readonly descentEm: number
}

/** What a text is drawn on. */
export interface TextPixels {
  /** Pixels of the screen or the image to 1u. */
  readonly pixelsPerU: number
  /** Firefox draws it. WebKit gets what Chromium has. */
  readonly gecko: boolean
}

/** "hanging" of a font that does not say where it is: this share of the ascent, in every browser. */
const HANGING_SHARE = .8
/** Firefox keeps a font size in 1/60 of the unit, and measures no font smaller or larger than this, in pixels. */
const GECKO = { sizeSteps: 60, minPixels: 8, maxPixels: 200 }
/** A half of Firefox's goes up, whatever the last digit of a double says. */
const FLOAT = 1e-5

/** Chromium keeps six decimals of a font size, and cuts it down to a whole 1/100 pixel, in single precision. */
function chromiumPixels(fontSize: number, pixelsPerU: number): number {
  const pixels = Math.fround(Math.fround(Math.round(fontSize * 1e6) / 1e6) * Math.fround(pixelsPerU))
  return Math.floor(Math.fround(pixels * 100)) / 100
}

/** Whole pixels above and below the baseline, and how many of them are 1u. */
function extents({ ascentEm, descentEm }: FontVerticalMetrics, fontSize: number, { pixelsPerU, gecko }: TextPixels) {
  if (!gecko) {
    const pixels = chromiumPixels(fontSize, pixelsPerU)
    const round = (em: number) => Math.round(Math.fround(Math.fround(em) * Math.fround(pixels)))
    return { scale: pixelsPerU, ascent: round(ascentEm), descent: round(descentEm) }
  }
  const size = Math.max(1, Math.round(fontSize * GECKO.sizeSteps)) / GECKO.sizeSteps
  const scale = Math.min(Math.max(pixelsPerU, GECKO.minPixels / size), GECKO.maxPixels / size)
  return { scale, ascent: Math.round(ascentEm * size * scale + FLOAT), descent: Math.round(descentEm * size * scale + FLOAT) }
}

/** Add to the y of the middle of a line of a legend, a tspan. Without `pixels`, the share of the font size as it is. */
export function centralBaselineShift(font: FontVerticalMetrics, fontSize: number, pixels?: TextPixels): number {
  if (!pixels) return (font.ascentEm - font.descentEm) / 2 * fontSize
  const { scale, ascent, descent } = extents(font, fontSize, pixels)
  const middle = (ascent - descent) / 2
  // Chromium puts a tspan on whole pixels of its text.
  return (pixels.gecko ? middle : Math.ceil(middle)) / scale
}

/** Add to the y a line hangs from. Without `pixels`, the share of the font size as it is. */
export function hangingBaselineShift(font: FontVerticalMetrics, fontSize: number, pixels?: TextPixels): number {
  if (!pixels) return font.ascentEm * HANGING_SHARE * fontSize
  const { scale, ascent } = extents(font, fontSize, pixels)
  return ascent * HANGING_SHARE / scale
}
