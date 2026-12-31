import type { TextPixels } from '../../../core/rendering/textBaseline'

/** Firefox, by its engine: Firefox on iOS is WebKit and does not say Gecko/. */
const gecko = () => typeof navigator !== 'undefined' && /\bGecko\/\d/.test(navigator.userAgent)

/** For what this browser draws at `pixelsPerU` pixels to 1u: an image, or the measuring of one. */
export function imageTextPixels(pixelsPerU: number): TextPixels {
  return { pixelsPerU, gecko: gecko() }
}

/** For what is on the screen, from the CSS pixels to 1u. */
export function screenTextPixels(cssPixelsPerU: number): TextPixels {
  return imageTextPixels(cssPixelsPerU * (typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1))
}
