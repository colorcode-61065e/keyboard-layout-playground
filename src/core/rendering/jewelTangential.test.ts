import { expect, it } from 'vitest'
import { createDefaultKey } from '../model/defaults'
import { LEGEND_POSITIONS } from '../model/layout'
import { computeKeyVisual } from './keyVisual'
import { DEFAULT_RENDER_TOKENS } from './tokens'
import type { RenderTokens } from './types'

function freeze<T>(value: T): T {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value) }
  return value
}
function fixture(width = 1, height = 1) {
  const k = createDefaultKey({ id: 'jewel', profile: 'JEWEL', position: { x: -2, y: 3 }, primary: { width, height } })
  LEGEND_POSITIONS.forEach(p => { k.legend.text[p] = p })
  return k
}
function body(tokens: RenderTokens = DEFAULT_RENDER_TOKENS) {
  const b = computeKeyVisual(fixture(), tokens).body
  if (b.kind !== 'jewel') throw new Error('Expected JEWEL')
  return b
}
it.each([[.85, .85], [1, 1], [1.25, 1], [2, 1], [1, 2]])(
  'shifts only JEWEL content by -0.030u for %s x %s without model mutation', (width, height) => {
    const k = freeze(fixture(width, height)), before = structuredClone(k)
    const tokens = freeze(structuredClone(DEFAULT_RENDER_TOKENS))
    const unshifted = computeKeyVisual(k, { ...tokens, jewel: { ...tokens.jewel, contentShiftY: 0 } })
    const shifted = computeKeyVisual(k, tokens)
    const a = unshifted.body, b = shifted.body
    if (a.kind !== 'jewel' || b.kind !== 'jewel') throw new Error()
    expect(b.outer).toEqual(a.outer)
    expect(b.top).toEqual(a.top)
    expect(b.primaryOuter).toEqual(a.primaryOuter)
    expect(b.primaryTop).toEqual(a.primaryTop)
    expect(b.baseColor).toEqual(a.baseColor)
    expect(b.rim.color).toBe(a.rim.color)
    expect(b.rim.width).toBe(a.rim.width)
    expect(b.rim.silhouette.radius).toBe(a.rim.silhouette.radius)
    a.rim.silhouette.roundedContours.forEach((contour, i) => contour.forEach((point, j) => {
      for (const part of ['entry', 'corner', 'exit'] as const) {
        expect(b.rim.silhouette.roundedContours[i][j][part].x).toBe(point[part].x)
        expect(b.rim.silhouette.roundedContours[i][j][part].y - point[part].y).toBeCloseTo(-.030)
      }
    }))
    for (const [from, to] of [[a.stone.center, b.stone.center], [a.stone.specular!.center, b.stone.specular!.center],
      [a.stone.gloss!.center, b.stone.gloss!.center]]) {
      expect(to.x).toBe(from.x)
      expect(to.y - from.y).toBeCloseTo(-.030)
    }
    expect(b.stone.radiusX).toBe(a.stone.radiusX)
    expect(b.stone.radiusY).toBe(a.stone.radiusY)
    expect(b.stone.surface).toEqual(a.stone.surface)
    expect(b.stone.radiusX * 2).toBeCloseTo((Math.min(width, height) - .055) * .667)
    expect(b.stone.radiusY / b.stone.radiusX).toBeCloseTo(.92)
    expect(shifted.legends).toEqual(unshifted.legends)
    expect(shifted.position).toEqual(unshifted.position)
    expect(shifted.rotation).toBe(unshifted.rotation)
    expect(computeKeyVisual(k, tokens)).toEqual(shifted)
    expect(k).toEqual(before)
  })
for (const role of ['specular', 'gloss'] as const) {
  it.each([[-1, -1], [-2, -1], [1, 0], [0, 1], [1, 1]])(
    role + ' is perpendicular to the actual radial vector for light %s,%s', (x, y) => {
      const b = body({ ...DEFAULT_RENDER_TOKENS, lighting: { direction: { x, y } } })
      const r = b.stone[role]!
      expect(r.radiusX).toBeGreaterThan(r.radiusY)
      const angle = r.orientation! * Math.PI / 180
      const dx = r.center.x - b.stone.center.x, dy = r.center.y - b.stone.center.y
      expect(Math.cos(angle) * dx + Math.sin(angle) * dy).toBeCloseTo(0, 14)
      const radialOffset = Math.hypot(dx / b.stone.radiusX, dy / b.stone.radiusY)
      expect(radialOffset).toBeCloseTo(DEFAULT_RENDER_TOKENS.jewel[role].radialOffset)
      // Every point on the reflection edge is inside the stone, without SVG clipping.
      for (let i = 0; i < 360; i++) {
        const t = i * Math.PI / 180
        const px = dx + r.radiusX * Math.cos(t) * Math.cos(angle) - r.radiusY * Math.sin(t) * Math.sin(angle)
        const py = dy + r.radiusX * Math.cos(t) * Math.sin(angle) + r.radiusY * Math.sin(t) * Math.cos(angle)
        expect((px / b.stone.radiusX) ** 2 + (py / b.stone.radiusY) ** 2).toBeLessThan(1)
      }
    })
  it(role + ' has deterministic soft fade and lives in the left-top quadrant', () => {
    const b = body(), r = b.stone[role]!, token = DEFAULT_RENDER_TOKENS.jewel[role]
    expect(r.center.x).toBeLessThan(b.stone.center.x)
    expect(r.center.y).toBeLessThan(b.stone.center.y)
    expect(r.orientation).toBeCloseTo(-47.38594403)
    expect(r.radiusY / r.radiusX).toBeCloseTo(token.aspectRatio)
    expect(r.surface!.stops).toEqual([{ offset: 0, color: '#FFFFFF', opacity: token.strength },
      { offset: token.fade.midOffset, color: '#FFFFFF', opacity: token.strength * token.fade.midOpacity },
      { offset: 1, color: '#FFFFFF', opacity: 0 }])
    expect(r.surface!.stops[1].opacity).toBeLessThan(r.opacity / 2)
    expect(body()).toEqual(b)
  })
}
it('gloss surrounds the smaller stronger specular nearer the circumference', () => {
  const { stone } = body()
  expect(stone.gloss!.radiusX).toBeGreaterThan(stone.specular!.radiusX)
  expect(stone.gloss!.radiusY).toBeGreaterThan(stone.specular!.radiusY)
  expect(stone.gloss!.opacity).toBeLessThan(stone.specular!.opacity)
  expect(DEFAULT_RENDER_TOKENS.jewel.gloss.radialOffset).toBeGreaterThan(DEFAULT_RENDER_TOKENS.jewel.specular.radialOffset)
})
it('zero reflection offset has a finite deterministic light-based orientation', () => {
  const tokens = structuredClone(DEFAULT_RENDER_TOKENS)
  tokens.jewel.specular.radialOffset = 0
  tokens.jewel.gloss.radialOffset = 0
  const { stone } = body(tokens)
  expect(stone.specular!.orientation).toBe(-45)
  expect(stone.gloss!.orientation).toBe(-45)
  expect(stone.specular!.center).toEqual(stone.center)
})
