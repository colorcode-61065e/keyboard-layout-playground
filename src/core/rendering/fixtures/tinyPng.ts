/** A valid PNG of one pixel: IHDR, IDAT and IEND, as Chrome writes them. */
export const TINY_PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgZGL+DwABFAEG1rmmRQAAAABJRU5ErkJggg=='), character => character.charCodeAt(0))
