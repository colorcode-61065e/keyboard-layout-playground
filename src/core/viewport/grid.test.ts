import { expect, it } from 'vitest'
import { computeRenderedGridSpacing, GRID_DOT_CONTRAST, gridDotRadiusPx, gridDotStyle } from './grid'
import { VIEWPORT_TOKENS } from './tokens'

const MIN_PX = VIEWPORT_TOKENS.minRenderedGridSpacingPx

const channels = (hex: string) => [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16))
const luma = ([r, g, b]: number[]) => .2126 * r + .7152 * g + .0722 * b
/** The colour a dot is drawn in on `background`. */
const drawnDot = (background: string) => {
  const { color, opacity } = gridDotStyle(background)
  const ink = channels(color)
  return channels(background).map((value, index) => value * (1 - opacity) + ink[index] * opacity)
}
/** WCAG relative luminance and contrast ratio. */
const luminance = (rgb: number[]) => luma(rgb.map(value => value / 255)
  .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4))
const contrastRatio = (a: number[], b: number[]) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + .05) / (dark + .05)
}

it.each([
  [.25, .25, 64, 1], [.25, .25, 32, 1], [.25, .25, 16, 2], [.25, .25, 8, 4],
  [.125, .125, 64, 1], [.125, .125, 32, 2], [.125, .125, 128, 1], [.125, .125, 8, 8],
  [.25, .5, 16, 2], [18 / 19.05, 17 / 19.05, 8, 2],
  [18 / 19.05, 17 / 19.05, 64, 1],
])('grid %s/%s at %s px/u uses multiplier %s', (x, y, scale, multiplier) => {
  const spacing = Object.freeze({ x, y })
  const rendered = computeRenderedGridSpacing(spacing, scale)
  expect(rendered).toEqual({ x: x * multiplier, y: y * multiplier, multiplier })
  expect(rendered.x / rendered.y).toBeCloseTo(x / y, 12)
  expect(Math.min(rendered.x, rendered.y) * scale).toBeGreaterThanOrEqual(MIN_PX)
  if (multiplier > 1) expect(Math.min(rendered.x, rendered.y) * scale / 2).toBeLessThan(MIN_PX)
  expect(spacing).toEqual({ x, y })
})
it('keeps 0.25u dots at every 0.25u at the phone overview (57%) and thins them out to 0.5u at 45%', () => {
  expect(MIN_PX).toBe(8)
  // 100% is defaultPixelsPerU; 57% puts 0.25u at 9.1px, 45% at 7.2px.
  expect(computeRenderedGridSpacing({ x: .25, y: .25 }, VIEWPORT_TOKENS.defaultPixelsPerU * .57).multiplier).toBe(1)
  expect(computeRenderedGridSpacing({ x: .25, y: .25 }, VIEWPORT_TOKENS.defaultPixelsPerU * .5).multiplier).toBe(1)
  expect(computeRenderedGridSpacing({ x: .25, y: .25 }, VIEWPORT_TOKENS.defaultPixelsPerU * .45).multiplier).toBe(2)
})
it('resolves subtle foreground contrast without modifying the background', () => {
  expect(gridDotStyle('#E8E8E8').color).toBe('#000000')
  expect(gridDotStyle('#24222A').color).toBe('#FFFFFF')
})
it.each([0, -1, NaN, Infinity, .049])('rejects invalid grid input %s', value => {
  expect(() => computeRenderedGridSpacing({ x: value, y: .25 }, 64)).toThrow(RangeError)
})

it('draws grid dots the same distance from any background', () => {
  expect(gridDotStyle('#E8E8E8')).toEqual({ color: '#000000', opacity: expect.closeTo(.4741, 3) })
  for (const background of ['#FDFDFE', '#E8E8E8', '#C0C0C0', '#24222A', '#000000']) {
    expect(Math.abs(luma(drawnDot(background)) - luma(channels(background))), background).toBeCloseTo(GRID_DOT_CONTRAST, 0)
  }
  expect(gridDotRadiusPx(3)).toBe(1.25)
  expect(gridDotRadiusPx(1)).toBe(1.5)
})

it.each([['Playground', '#E8E8E8'], ['TOML editor and guide', '#FDFDFE']])('draws dots at 3:1 or more on the default background of the %s', (_, background) => {
  expect(contrastRatio(drawnDot(background), channels(background))).toBeGreaterThanOrEqual(3)
})

it('stops at an opacity of .6 on a mid-tone background, never fainter than the earlier 70 luma steps gave', () => {
  expect(gridDotStyle('#808080').opacity).toBe(.6)
  for (let value = 0; value <= 255; value += 1) {
    const background = '#' + value.toString(16).padStart(2, '0').repeat(3)
    const { opacity } = gridDotStyle(background)
    const room = value >= 128 ? value : 255 - value
    expect(opacity, background).toBeLessThanOrEqual(.6)
    expect(opacity, background).toBeGreaterThanOrEqual(Math.min(.6, 70 / room))
  }
})
