import { expect, it } from 'vitest'
import { createDefaultKey } from '../model/defaults'
import { LEGEND_POSITIONS } from '../model/layout'
import type { StandardKeycapProfile } from '../model/layout'
import { computeKeyVisual } from './keyVisual'
import { computeSilhouette } from './silhouette'
import { DEFAULT_RENDER_TOKENS } from './tokens'

const key = (profile: StandardKeycapProfile, width = 1, height = 1) =>
  createDefaultKey({ id: 'body-face', profile, position: { x: 0, y: 0 }, primary: { width, height } })
function freeze<T>(value: T): T {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value) }
  return value
}
const sizes = [1, 1.25, 2]
it.each((['DOYS', 'LAK'] as const).flatMap(profile => sizes.map(width => ({ profile, width }))))(
  '$profile $width u has an unchanged footprint, contained smaller face and wider lower wall', ({ profile, width }) => {
    const k = key(profile, width)
    LEGEND_POSITIONS.forEach(position => { k.legend.text[position] = 'A\nB' })
    k.legend.defaultSize = 9
    const original = structuredClone(k)
    const tokens = freeze(structuredClone(DEFAULT_RENDER_TOKENS))
    const visual = computeKeyVisual(freeze(k), tokens), b = visual.body
    if (b.kind !== 'standard' || b.relief?.kind !== 'raised') throw new Error()
    const r = b.relief
    expect(r.bodyBounds).toEqual(b.frontTop)
    expect(r.faceBounds).toEqual(b.primaryTop)
    expect(r.faceShape).toEqual(b.top)
    expect(r.faceInset).toBe(.025)
    expect(r.faceOffset).toEqual({ x: 0, y: -.015 })
    const gaps = [r.faceBounds.minX - r.bodyBounds.minX, r.bodyBounds.maxX - r.faceBounds.maxX,
      r.faceBounds.minY - r.bodyBounds.minY, r.bodyBounds.maxY - r.faceBounds.maxY]
    gaps.forEach(gap => expect(gap).toBeGreaterThan(0))
    expect(gaps[0]).toBeCloseTo(.025)
    expect(gaps[1]).toBeCloseTo(.025)
    expect(gaps[2]).toBeCloseTo(.010)
    expect(gaps[3]).toBeCloseTo(.040)
    expect(r.depth).toBeCloseTo(gaps[3])
    expect(r.depth).toBeGreaterThan(tokens.baseRelief.depthY)
    expect(r.wallColor).not.toBe(r.faceColor)
    expect(r.highlight?.shape).toEqual(r.faceShape)
    expect(r.highlight?.strength).toBe(.12)
    expect(r.highlight?.width).toBe(.010)
    expect(r.highlight?.direction.x).toBeCloseTo(-Math.SQRT1_2)
    expect(r.highlight?.direction.y).toBeCloseTo(-Math.SQRT1_2)
    expect(r.highlight?.offset.x).toBeCloseTo(-Math.SQRT1_2 * .010)
    expect(r.highlight?.offset.y).toBeCloseTo(-Math.SQRT1_2 * .010)
    expect('highlightOffset' in r).toBe(false)
    expect('wallOffset' in r).toBe(false)
    expect('separationOffset' in r).toBe(false)
    if (profile === 'DOYS') {
      expect(r.bodyShape.kind).toBe(width === 1 ? 'circle' : 'capsule')
      if (r.bodyShape.kind === 'silhouette' || r.faceShape.kind === 'silhouette') throw new Error()
      expect(r.bodyShape.radius).toBeCloseTo(.375)
      expect(r.faceShape.radius).toBeCloseTo(.350)
      // Sample the complete face perimeter against the body's medial segment.
      // The positive clearance includes right-top and left-bottom, not only cardinal points.
      const centerY = .5 - .015
      const leftCenter = .5, rightCenter = width - .5
      for (let angle = 0; angle < 360; angle++) {
        const theta = angle * Math.PI / 180
        const x = (Math.cos(theta) < 0 ? leftCenter : rightCenter) + .35 * Math.cos(theta)
        const y = centerY + .35 * Math.sin(theta)
        const nearestX = Math.max(leftCenter, Math.min(rightCenter, x))
        expect(.375 - Math.hypot(x - nearestX, y - .5)).toBeGreaterThan(.0099)
      }
    } else {
      if (r.bodyShape.kind !== 'silhouette' || r.faceShape.kind !== 'silhouette') throw new Error()
      expect(r.bodyShape.silhouette).toEqual(computeSilhouette(k.shape, .135, .135, .05))
      expect(r.faceShape.silhouette).toEqual(computeSilhouette(k.shape, .16, .16, .025, -.015))
      expect(r.bodyShape.silhouette.contours).toHaveLength(1)
      expect(r.faceShape.silhouette.contours).toHaveLength(1)
      expect(r.bodyShape.silhouette.roundedContours[0]).toHaveLength(4)
    }
    const top = visual.legends.filter(l => !l.position.startsWith('front'))
    expect(top).toHaveLength(9)
    expect(top[0].x).toBeCloseTo(b.primaryTop.minX + DEFAULT_RENDER_TOKENS.legend.padding)
    expect(top[0].blockTop).toBeCloseTo(b.primaryTop.minY + DEFAULT_RENDER_TOKENS.legend.padding)
    expect(top[8].x).toBeCloseTo(b.primaryTop.maxX - DEFAULT_RENDER_TOKENS.legend.padding)
    expect(top[8].blockTop + top[8].blockHeight).toBeCloseTo(b.primaryTop.maxY - DEFAULT_RENDER_TOKENS.legend.padding)
    top.forEach(l => expect(l.fontSize).toBe(12 / 27))
    const noInset = computeKeyVisual(k, { ...tokens, raisedRelief: { ...tokens.raisedRelief, faceInset: 0, faceOffsetY: 0 } })
    expect(visual.legends.filter(l => l.position.startsWith('front')))
      .toEqual(noInset.legends.filter(l => l.position.startsWith('front')))
    const noHighlight = computeKeyVisual(k, { ...tokens, raisedRelief: { ...tokens.raisedRelief,
      highlightStrength: 0, highlightWidth: 0 } })
    if (noHighlight.body.kind !== 'standard' || noHighlight.body.relief?.kind !== 'raised') throw new Error()
    expect({ ...r, highlight: undefined }).toEqual(noHighlight.body.relief)
    expect(noHighlight.body.top).toEqual(b.top)
    expect(noHighlight.body.primaryTop).toEqual(b.primaryTop)
    expect(computeKeyVisual(k, tokens)).toEqual(visual)
    expect(k).toEqual(original)
  })
it.each((['DOYS', 'LAK'] as const).flatMap(profile => sizes.map(width => ({ profile, width }))))(
  '$profile $width u keeps the partial highlight inside the unchanged raised body footprint', ({ profile, width }) => {
    const body = computeKeyVisual(key(profile, width)).body
    if (body.kind !== 'standard' || body.relief?.kind !== 'raised' || !body.relief.highlight) throw new Error()
    const { bodyBounds, faceBounds, highlight } = body.relief
    expect(faceBounds.minX + highlight.offset.x).toBeGreaterThanOrEqual(bodyBounds.minX)
    expect(faceBounds.minY + highlight.offset.y).toBeGreaterThanOrEqual(bodyBounds.minY)
    expect(faceBounds.maxX + highlight.offset.x).toBeLessThanOrEqual(bodyBounds.maxX)
    expect(faceBounds.maxY + highlight.offset.y).toBeLessThanOrEqual(bodyBounds.maxY)
  })
it.each(['CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK'] as const)('%s lower thickness preserves the base face and outline', profile => {
  const k = key(profile, 2), b = computeKeyVisual(k).body
  if (b.kind !== 'standard' || b.baseRelief.kind !== 'lower-wall') throw new Error()
  expect(b.baseRelief.offset).toEqual({ x: .010, y: .025 })
  expect(b.baseRelief.offset.y).toBeGreaterThan(b.baseRelief.offset.x)
  expect(b.baseRelief.faceShape).toEqual(b.outer)
  expect(b.baseRelief.thicknessShape).toEqual(b.outer)
  expect('highlightOffset' in b.baseRelief).toBe(false)
  const p = DEFAULT_RENDER_TOKENS.profiles[profile]
  expect(b.outer).toEqual(computeSilhouette(k.shape, p.capInset, p.capInset, p.outerRadius))
  expect(b.baseOutline).toEqual({ width: .015, color: '#000000', opacity: .28 })
})
it.each([1, 1.25, 2])('LCK %su changes only base relief when switching the thickness mode', width => {
  const k = key('LCK', width)
  const revised = computeKeyVisual(k)
  const oldBase = computeKeyVisual(k, { ...DEFAULT_RENDER_TOKENS,
    baseRelief: { ...DEFAULT_RENDER_TOKENS.baseRelief, lowProfileMode: 'offset' } })
  if (revised.body.kind !== 'standard' || oldBase.body.kind !== 'standard') throw new Error()
  expect({ ...revised.body, baseRelief: oldBase.body.baseRelief }).toEqual(oldBase.body)
  expect(revised.legends).toEqual(oldBase.legends)
  expect(revised.body.relief?.kind).toBe('concave-spherical')
})
it.each(['DOYS', 'LAK'] as const)('%s tiny valid geometry stays finite without changing Formal values', profile => {
  for (const size of [.01, .25, .28, .3]) {
    const k = freeze(key(profile, size, size)), visual = computeKeyVisual(k), b = visual.body
    if (b.kind !== 'standard' || b.relief?.kind !== 'raised') throw new Error()
    expect(b.primaryTop.minX).toBeLessThanOrEqual(b.primaryTop.maxX)
    expect(b.primaryTop.minY).toBeLessThanOrEqual(b.primaryTop.maxY)
    expect(JSON.stringify(visual)).not.toMatch(/NaN|Infinity/)
    expect(k.shape.primary).toEqual({ width: size, height: size })
  }
})
it('vertical DOYS uses a smaller vertical capsule with an upward face', () => {
  const b = computeKeyVisual(key('DOYS', 1, 2)).body
  if (b.kind !== 'standard' || b.relief?.kind !== 'raised' || b.top.kind !== 'capsule') throw new Error()
  expect(b.top.orientation).toBe('vertical')
  expect(b.top.radius).toBeCloseTo(.35)
  expect(b.primaryTop.minX).toBeCloseTo(.15)
  expect(b.primaryTop.maxX).toBeCloseTo(.85)
  expect(b.primaryTop.minY).toBeCloseTo(.135)
  expect(b.primaryTop.maxY).toBeCloseTo(1.835)
})
