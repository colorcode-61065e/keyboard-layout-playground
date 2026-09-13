import { expect, it } from 'vitest'
import { computeRenderedGridSpacing, gridColor } from './grid'

it.each([
  [.25, .25, 64, 1], [.25, .25, 32, 2], [.25, .25, 16, 4], [.25, .25, 8, 8],
  [.125, .125, 64, 2], [.125, .125, 128, 1], [.125, .125, 8, 16],
  [.25, .5, 16, 4], [18 / 19.05, 17 / 19.05, 8, 2],
  [18 / 19.05, 17 / 19.05, 64, 1],
])('grid %s/%s at %s px/u uses multiplier %s', (x, y, scale, multiplier) => {
  const spacing = Object.freeze({ x, y })
  const rendered = computeRenderedGridSpacing(spacing, scale)
  expect(rendered).toEqual({ x: x * multiplier, y: y * multiplier, multiplier })
  expect(rendered.x / rendered.y).toBeCloseTo(x / y, 12)
  expect(Math.min(rendered.x, rendered.y) * scale).toBeGreaterThanOrEqual(10)
  if (multiplier > 1) expect(Math.min(rendered.x, rendered.y) * scale / 2).toBeLessThan(10)
  expect(spacing).toEqual({ x, y })
})
it('resolves subtle foreground contrast without modifying the background', () => {
  expect(gridColor('#E8E8E8')).toBe('#000000')
  expect(gridColor('#24222A')).toBe('#FFFFFF')
})
it.each([0, -1, NaN, Infinity, .049])('rejects invalid grid input %s', value => {
  expect(() => computeRenderedGridSpacing({ x: value, y: .25 }, 64)).toThrow(RangeError)
})
