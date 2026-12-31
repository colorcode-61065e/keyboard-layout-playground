import { describe, expect, it } from 'vitest'
import { centralBaselineShift, hangingBaselineShift } from './textBaseline'
import { DEFAULT_LEGEND_FONT } from './tokens'
import { LEGEND_FONT_PRESETS } from '../../shared/legend-fonts/registry'

const font = (id: string) => id === 'arial' ? DEFAULT_LEGEND_FONT : LEGEND_FONT_PRESETS.find(preset => preset.id === id)!
/** A small, a middling and a large font size at 72, 150 and 300 dpi. */
const DRAWN = [{ fontSize: 3 / 27, pixelsPerU: 54 }, { fontSize: 5 / 27, pixelsPerU: 112.5 }, { fontSize: 9 / 27, pixelsPerU: 225 }]

// Rows of pixels between a text with the attribute and one without, counted in what the browsers draw.
describe('the baseline dominant-baseline gave, in pixels', () => {
  it.each([
    ['arial', [2, 8, 26], [4, 15.2, 54.4]], ['neutral', [3, 9, 33], [5.6, 19.2, 69.6]], ['modern', [2, 8, 29], [4.8, 17.6, 64.8]],
    ['kawaii', [2, 7, 24], [4, 14.4, 51.2]], ['gothic', [2, 8, 28], [4.8, 17.6, 63.2]], ['starlight', [2, 8, 29], [4, 14.4, 52.8]],
    ['pixel', [3, 10, 36], [4.8, 17.6, 64.8]], ['electric', [2, 6, 22], [4, 12.8, 47.2]],
  ])('%s in Chromium', (id, central, hanging) => DRAWN.forEach(({ fontSize, pixelsPerU }, i) => {
    const pixels = { pixelsPerU, gecko: false }
    expect(centralBaselineShift(font(id), fontSize, pixels) * pixelsPerU).toBeCloseTo(central[i], 9)
    expect(hangingBaselineShift(font(id), fontSize, pixels) * pixelsPerU).toBeCloseTo(hanging[i], 9)
  }))
  it.each([
    ['arial', [7.5, 26], [15.2, 54.4]], ['neutral', [9, 32.5], [19.2, 69.6]], ['modern', [7.5, 28.5], [17.6, 64.8]],
    ['kawaii', [6.5, 24], [14.4, 52]], ['gothic', [8, 28], [17.6, 63.2]], ['starlight', [8, 28.5], [14.4, 52.8]],
    ['pixel', [10, 36], [17.6, 64.8]], ['electric', [6, 22], [12.8, 47.2]],
  ])('%s in Firefox', (id, central, hanging) => DRAWN.slice(1).forEach(({ fontSize, pixelsPerU }, i) => {
    const pixels = { pixelsPerU, gecko: true }
    expect(centralBaselineShift(font(id), fontSize, pixels) * pixelsPerU).toBeCloseTo(central[i], 9)
    expect(hangingBaselineShift(font(id), fontSize, pixels) * pixelsPerU).toBeCloseTo(hanging[i], 9)
  }))
  it('repeats how Chromium keeps a font size: six decimals, then whole hundredths of a pixel', () => {
    // 1/9 of 112.5 is 12.5, but .111111 of it is not: an ascent of 14.488, not 14.5.
    expect(hangingBaselineShift(font('neutral'), 1 / 9, { pixelsPerU: 112.5, gecko: false }) * 112.5).toBeCloseTo(14 * .8, 9)
    expect(hangingBaselineShift(font('neutral'), .125, { pixelsPerU: 100, gecko: false }) * 100).toBeCloseTo(15 * .8, 9)
  })
  it('measures no font below 8 pixels in Firefox', () => {
    // .111 is kept as 7/60; at 8 pixels the ascent of Arial is 7.
    expect(hangingBaselineShift(font('arial'), 1 / 9, { pixelsPerU: 54, gecko: true })).toBeCloseTo(7 * .8 / (8 / (7 / 60)), 12)
  })
})

it('is the share of the font size where nothing is known of the pixels, and at most a pixel off it elsewhere', () => {
  for (const { ascentEm, descentEm } of [DEFAULT_LEGEND_FONT, ...LEGEND_FONT_PRESETS]) for (let size = 1; size <= 12; size++) {
    const metrics = { ascentEm, descentEm }, fontSize = size / 27
    const central = centralBaselineShift(metrics, fontSize), hanging = hangingBaselineShift(metrics, fontSize)
    expect(central).toBeCloseTo((ascentEm - descentEm) / 2 * fontSize, 12)
    expect(hanging).toBeCloseTo(ascentEm * .8 * fontSize, 12)
    for (const pixelsPerU of [54, 64, 112.5, 225]) {
      const pixels = { pixelsPerU, gecko: false }
      expect(Math.abs(centralBaselineShift(metrics, fontSize, pixels) - central) * pixelsPerU).toBeLessThanOrEqual(1.02)
      expect(Math.abs(hangingBaselineShift(metrics, fontSize, pixels) - hanging) * pixelsPerU).toBeLessThanOrEqual(.5)
    }
  }
})
