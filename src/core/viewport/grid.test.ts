import { expect, it } from 'vitest'
import { computeRenderedGridSpacing, gridDotRadiusPx, gridDotStyle } from './grid'
import { VIEWPORT_TOKENS } from './tokens'

const MIN_PX = VIEWPORT_TOKENS.minRenderedGridSpacingPx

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
  // The phone Playground's look on its default background is the reference.
  expect(gridDotStyle('#E8E8E8')).toEqual({ color: '#000000', opacity: expect.closeTo(.3017, 3) })
  for (const background of ['#FDFDFE', '#E8E8E8', '#C0C0C0', '#24222A', '#000000']) {
    const { color, opacity } = gridDotStyle(background)
    const luma = (hex: string) => { const [r, g, b] = [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16)); return .2126 * r + .7152 * g + .0722 * b }
    const ink = luma(color)
    const dot = luma(background) * (1 - opacity) + ink * opacity
    expect(Math.abs(dot - luma(background)), background).toBeCloseTo(70, 0)
  }
  expect(gridDotRadiusPx(3)).toBe(1.25)
  expect(gridDotRadiusPx(1)).toBe(1.5)
})
