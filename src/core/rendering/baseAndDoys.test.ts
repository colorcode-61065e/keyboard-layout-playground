import { expect, it } from 'vitest'
import { createDefaultKey } from '../model/defaults'
import type { StandardKeycapProfile } from '../model/layout'
import { computeKeyVisual } from './keyVisual'
import { resolveProfileVisual } from './profileVisual'
import { computeSilhouette } from './silhouette'
import { DEFAULT_RENDER_TOKENS } from './tokens'

const key = (profile: StandardKeycapProfile = 'DOYS', width = 1, height = 1) =>
  createDefaultKey({ id: 'k', profile, primary: { width, height }, position: { x: 0, y: 0 } })
function freeze<T>(v: T): T {
  if (v && typeof v === 'object') { Object.values(v).forEach(freeze); Object.freeze(v) }
  return v
}
it('keeps only the independent base outline token', () => {
  expect(DEFAULT_RENDER_TOKENS.baseOutline).toEqual({ width: .015, color: '#000000', opacity: .28 })
  expect('topOutline' in DEFAULT_RENDER_TOKENS).toBe(false)
})
it('centralizes shared lighting, base, raised and spherical-concavity tuning in renderer tokens', () => {
  expect(DEFAULT_RENDER_TOKENS.lighting).toEqual({ direction: { x: -1, y: -1 } })
  expect(DEFAULT_RENDER_TOKENS.baseRelief).toEqual({ lowProfileMode: 'lower-wall', depthX: .010, depthY: .025, depth: .018, shadowStrength: .10, highlightStrength: .07 })
  expect(DEFAULT_RENDER_TOKENS.raisedRelief).toEqual({ mode: 'body-face', faceInset: .025, faceOffsetY: -.015,
    wallShadowStrength: .20, highlightStrength: .12, highlightWidth: .010 })
  expect(DEFAULT_RENDER_TOKENS.lckConcavity).toEqual({ shadowStrength: .14, highlightStrength: .12,
    innerStrengthRatio: .45, spread: .50 })
})
it.each(['DCS', 'OEM', 'DSA', 'SA', 'CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK'] as const)(
  '%s receives the shared subtle base relief without changing its geometry', profile => {
  const k = freeze(key(profile)); const before = structuredClone(k)
  const body = computeKeyVisual(k).body
  if (body.kind !== 'standard') throw new Error()
  if (body.baseRelief.kind === 'lower-wall') {
    expect(['CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK']).toContain(profile)
    expect(body.baseRelief.offset).toEqual({ x: .010, y: .025 })
    expect(body.baseRelief.faceShape).toEqual(body.outer)
  } else {
    expect(['DCS', 'OEM', 'DSA', 'SA']).toContain(profile)
    expect(body.baseRelief.highlightOffset.x).toBeLessThan(0)
    expect(body.baseRelief.highlightOffset.y).toBeLessThan(0)
    expect(body.baseRelief.shadowOffset.x).toBeGreaterThan(0)
    expect(body.baseRelief.shadowOffset.y).toBeGreaterThan(0)
    expect(Math.hypot(body.baseRelief.shadowOffset.x, body.baseRelief.shadowOffset.y)).toBeCloseTo(.018)
  }
  const repeated = computeKeyVisual(k).body
  if (repeated.kind !== 'standard') throw new Error()
  expect(body.baseRelief).toEqual(repeated.baseRelief)
  expect(k).toEqual(before)
  })
it('keeps lighting direction separate from the raised viewing offset', () => {
  const tokens = freeze({ ...structuredClone(DEFAULT_RENDER_TOKENS), lighting: { direction: { x: 1, y: 0 } } })
  const dcs = computeKeyVisual(key('DCS'), tokens).body
  const doys = computeKeyVisual(key('DOYS'), tokens).body
  const lck = computeKeyVisual(key('LCK'), tokens).body
  if (dcs.kind !== 'standard' || doys.kind !== 'standard' || lck.kind !== 'standard'
    || dcs.baseRelief.kind !== 'offset' || doys.relief?.kind !== 'raised' || lck.relief?.kind !== 'concave-spherical') throw new Error()
  expect(dcs.baseRelief.highlightOffset).toEqual({ x: .018, y: 0 })
  expect(dcs.baseRelief.shadowOffset.x).toBe(-.018)
  expect(dcs.baseRelief.shadowOffset.y).toBeCloseTo(0)
  expect(doys.relief.faceOffset).toEqual({ x: 0, y: -.015 })
  expect(doys.relief.depth).toBeCloseTo(.04)
  expect(doys.relief.highlight?.direction).toEqual({ x: 1, y: 0 })
  expect(doys.relief.highlight?.offset).toEqual({ x: .010, y: 0 })
  expect(lck.relief.gradient).toEqual({ start: { x: 1, y: .5 }, end: { x: 0, y: .5 } })
})
it('overrides base outline without changing geometry, input or previous visual', () => {
  const k = freeze(key())
  const before = structuredClone(k)
  const original = freeze(computeKeyVisual(k))
  const tokens = freeze({ ...structuredClone(DEFAULT_RENDER_TOKENS), baseOutline: { width: .03, color: '#123456', opacity: .7 } })
  const v = computeKeyVisual(k, tokens)
  if (v.body.kind !== 'standard' || original.body.kind !== 'standard') throw new Error()
  expect(v.body.baseOutline).toEqual(tokens.baseOutline)
  expect({ ...v.body, baseOutline: original.body.baseOutline }).toEqual(original.body)
  expect(k).toEqual(before)
})

it.each([[1, 1, 'circle'], [1.25, 1, 'capsule'], [1, 1.5, 'capsule'], [2, 1.25, 'capsule']] as const)(
  'DOYS %s x %s uses an inset, upward-shifted %s and its bounds as the Legend frame', (width, height, kind) => {
  const k = key('DOYS', width, height)
  k.legend.text['top-left'] = 'A'; k.legend.text.center = 'B'
  const before = structuredClone(k)
  const visual = computeKeyVisual(freeze(k)); const b = visual.body
  if (b.kind !== 'standard' || b.top.kind !== kind) throw new Error()
  const candidate = { minX: .150, minY: .135, maxX: width - .150, maxY: height - .165 }
  for (const edge of ['minX', 'minY', 'maxX', 'maxY'] as const) expect(b.primaryTop[edge]).toBeCloseTo(candidate[edge])
  if (b.top.kind === 'circle') {
    expect(b.top.center).toEqual({ x: width / 2, y: height / 2 - .015 })
    expect(b.top.radius).toBeCloseTo((width - .30) / 2)
  } else {
    for (const edge of ['minX', 'minY', 'maxX', 'maxY'] as const) expect(b.top.bounds[edge]).toBeCloseTo(candidate[edge])
    expect(b.top.radius).toBeCloseTo(Math.min(width - .30, height - .30) / 2)
    expect(b.top.orientation).toBe(width > height ? 'horizontal' : 'vertical')
  }
  expect(b.outer).toEqual(computeSilhouette(k.shape, .025, .025, .070))
  expect(visual.legends[0].x).toBeCloseTo(candidate.minX + DEFAULT_RENDER_TOKENS.legend.padding)
  expect(visual.legends[1].x).toBe(width / 2)
  expect(b.relief?.kind).toBe('raised')
  expect(computeKeyVisual(k)).toEqual(visual)
  expect(k).toEqual(before)
  })
it('DOYS ignores row and Secondary for its Primary-based rounded Top and Legend', () => {
  const k = key('DOYS', 1.25); k.legend.text.center = 'A'
  const before = computeKeyVisual(k)
  k.keycapStyle.profileRow = 5
  k.shape.secondary = { offsetX: -1, offsetY: 0, width: 2, height: 1 }
  const after = computeKeyVisual(k)
  expect(after.body.top).toEqual(before.body.top)
  expect(after.legends).toEqual(before.legends)
})
it.each(['DCS', 'OEM', 'DSA', 'SA', 'CHICKLET', 'FLAT', 'LAK'] as const)('%s retains its silhouette family with a smaller face for LAK', profile => {
  const k = key(profile, 1.25); const b = computeKeyVisual(k).body
  if (b.kind !== 'standard' || b.top.kind !== 'silhouette') throw new Error()
  const p = DEFAULT_RENDER_TOKENS.profiles[profile]
  const inset = profile === 'LAK' ? .025 : 0
  const shiftY = resolveProfileVisual(profile).topShiftY + (profile === 'LAK' ? -.015 : 0)
  expect(b.top.silhouette).toEqual(computeSilhouette(k.shape, p.capInset + p.topInsetX + inset,
    p.capInset + p.topInsetY + inset, p.topRadius - inset, shiftY))
})
it.each([[1, 1, 'circle'], [1.25, 1, 'capsule'], [1, 1.5, 'capsule'], [2, 1.25, 'capsule']] as const)(
  'LCK %s x %s keeps a rounded-square base around a %s spherical concavity', (width, height, kind) => {
  const k = key('LCK', width, height); const before = structuredClone(k)
  const b = computeKeyVisual(freeze(k)).body
  if (b.kind !== 'standard' || b.top.kind !== kind) throw new Error()
  const candidate = { minX: .105, minY: .105, maxX: width - .105, maxY: height - .105 }
  for (const edge of ['minX', 'minY', 'maxX', 'maxY'] as const) expect(b.primaryTop[edge]).toBeCloseTo(candidate[edge])
  if (b.top.kind === 'circle') expect(b.top.radius).toBeCloseTo(.395)
  else {
    for (const edge of ['minX', 'minY', 'maxX', 'maxY'] as const) expect(b.top.bounds[edge]).toBeCloseTo(candidate[edge])
    expect(b.top.radius).toBeCloseTo(Math.min(width - .21, height - .21) / 2)
    expect(b.top.orientation).toBe(width > height ? 'horizontal' : 'vertical')
  }
  expect(b.outer).toEqual(computeSilhouette(k.shape, .025, .025, .060))
  expect(b.outer.contours[0]).toHaveLength(4)
  expect(b.baseColor).toBe(b.topColor.value)
  expect(b.relief?.kind).toBe('concave-spherical')
  if (b.relief?.kind !== 'concave-spherical') throw new Error()
  expect(b.relief.stops[2]).toEqual({ offset: .5, color: b.topColor.value })
  expect(k).toEqual(before)
  })
it('DOYS and LCK share rounded geometry without sharing visual treatment', () => {
  const doys = computeKeyVisual(key('DOYS', 2)).body
  const lck = computeKeyVisual(key('LCK', 2)).body
  if (doys.kind !== 'standard' || lck.kind !== 'standard' || doys.top.kind !== 'capsule' || lck.top.kind !== 'capsule') throw new Error()
  expect(doys.top.orientation).toBe(lck.top.orientation)
  expect(doys.top.radius).not.toBe(lck.top.radius)
  expect(doys.relief?.kind).toBe('raised')
  expect(lck.relief?.kind).toBe('concave-spherical')
})
it('capsule straight section grows with the long side and is never an ellipse', () => {
  const widths = [1.25, 2]
  const lengths = widths.map(width => {
    const body = computeKeyVisual(key('DOYS', width)).body
    if (body.kind !== 'standard' || body.top.kind !== 'capsule') throw new Error()
    return body.top.bounds.maxX - body.top.bounds.minX - 2 * body.top.radius
  })
  expect(lengths[0]).toBeCloseTo(.25)
  expect(lengths[1]).toBeCloseTo(1)
  expect(lengths[1]).toBeGreaterThan(lengths[0])
})
it.each([1, 2])('LAK %su keeps rounded silhouette geometry and never becomes a capsule', width => {
  const k = freeze(key('LAK', width)); const before = structuredClone(k)
  const body = computeKeyVisual(k).body
  if (body.kind !== 'standard' || body.top.kind !== 'silhouette') throw new Error()
  expect(body.top.silhouette).toEqual(computeSilhouette(k.shape, .160, .160, .025, -.015))
  expect(body.primaryTop.maxX - body.primaryTop.minX).toBeCloseTo(width - .32)
  expect(body.primaryTop.maxY - body.primaryTop.minY).toBeCloseTo(.68)
  expect(body.baseColor).toBe(body.topColor.value)
  expect(body.relief?.kind).toBe('raised')
  expect(k).toEqual(before)
})
it('DOYS and LAK share raised lighting data while retaining different Top geometry', () => {
  const doys = computeKeyVisual(key('DOYS', 2)).body
  const lak = computeKeyVisual(key('LAK', 2)).body
  if (doys.kind !== 'standard' || lak.kind !== 'standard' || doys.relief?.kind !== 'raised' || lak.relief?.kind !== 'raised') throw new Error()
  expect(doys.top.kind).toBe('capsule')
  expect(lak.top.kind).toBe('silhouette')
  expect(doys.relief.faceOffset).toEqual(lak.relief.faceOffset)
  expect(doys.relief.depth).toBe(lak.relief.depth)
  expect(doys.relief.wallColor).toBe(lak.relief.wallColor)
  expect(doys.relief.faceInset).toBe(.025)
  expect(doys.relief.faceOffset).toEqual({ x: 0, y: -.015 })
  expect(doys.relief.depth).toBeCloseTo(.04)
  expect({ ...doys.relief.highlight, shape: lak.relief.highlight?.shape }).toEqual(lak.relief.highlight)
  expect(doys.relief.highlight?.strength).toBe(.12)
  expect(doys.relief.highlight?.width).toBe(.010)
  expect(doys.relief.highlight?.direction.x).toBeCloseTo(-Math.SQRT1_2)
  expect(doys.relief.highlight?.direction.y).toBeCloseTo(-Math.SQRT1_2)
  expect(doys.relief.highlight?.offset.x).toBeCloseTo(-Math.SQRT1_2 * .010)
  expect(doys.relief.highlight?.offset.y).toBeCloseTo(-Math.SQRT1_2 * .010)
  expect('separationOffset' in doys.relief).toBe(false)
})
