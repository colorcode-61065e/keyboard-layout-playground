/**
 * How the texts drawn in the Legend Font are set: each character as typed, without ligatures. Pixel's own font has
 * empty glyphs for ff, fi, fl, ffi and ffl, so that "Office" lost three letters. Written twice: the attribute also
 * works where an SVG is shown without its styles (browsers know no attribute for font-variant-ligatures alone).
 */
export const LITERAL_TEXT = {
  fontVariant: 'none', xmlSpace: 'preserve', style: { whiteSpace: 'pre', fontVariantLigatures: 'none' },
} as const
