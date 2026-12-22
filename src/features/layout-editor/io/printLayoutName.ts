const PX_PER_PT = 300 / 72
export const LAYOUT_NAME_FONT_PX = 9 * PX_PER_PT

function graphemes(text: string): string[] {
  // Without Intl.Segmenter (Firefox before 125), whole code points at least.
  if (typeof Intl.Segmenter !== 'function') return Array.from(text)
  return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), part => part.segment)
}

/** `name` on one line, its end replaced with … when it is wider than `maxWidth`. */
export function fitLayoutName(name: string, maxWidth: number, measure: (text: string) => number): string {
  const line = name.replace(/[\r\n\u0085\u2028\u2029]+/g, ' ').trim()
  if (measure(line) <= maxWidth) return line
  const parts = graphemes(line)
  const shortened = (count: number) => parts.slice(0, count).join('').trimEnd() + '…'
  let fits = 0, tooLong = parts.length
  while (tooLong - fits > 1) {
    const middle = Math.floor((fits + tooLong) / 2)
    if (measure(shortened(middle)) <= maxWidth) fits = middle
    else tooLong = middle
  }
  return shortened(fits)
}

/** The page's own text font. */
export function layoutNameFont(): string {
  return `400 ${LAYOUT_NAME_FONT_PX}px ${getComputedStyle(document.body).fontFamily || 'sans-serif'}`
}

/** Loads the faces `name` needs. The Japanese ones come in a stylesheet that may not have been loaded yet. */
export async function loadLayoutNameFont(name: string): Promise<void> {
  await import('../../../styles/fonts-ja.css')
  await document.fonts?.load(layoutNameFont(), name + '…')
}

/** Draws the name in black, from the left edge of a canvas already painted white. */
export function paintLayoutName(context: CanvasRenderingContext2D, name: string, width: number, height: number) {
  context.font = layoutNameFont()
  context.textAlign = 'left'
  context.textBaseline = 'alphabetic'
  context.fillStyle = '#000000'
  // Some first letters reach a little to the left of their starting point.
  const left = Math.ceil(LAYOUT_NAME_FONT_PX / 10)
  const text = fitLayoutName(name, width - 2 * left, value => context.measureText(value).width)
  context.fillText(text, left, Math.round(height / 2 + LAYOUT_NAME_FONT_PX * .36))
}
