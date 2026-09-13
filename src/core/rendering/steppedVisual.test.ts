import { expect, it } from 'vitest'
import { createDefaultKey } from '../model/defaults'
import type { Key, KeycapStyle } from '../model/layout'
import { mixColor } from './color'
import { computeKeyVisual } from './keyVisual'
import { computeSilhouette } from './silhouette'
import { DEFAULT_RENDER_TOKENS } from './tokens'

function key(profile: KeycapStyle['profile'] = 'DCS'): Key {
  const value = createDefaultKey({ id: 'stepped-' + profile, profile, position: { x: 2, y: 3 },
    primary: { width: 1.25, height: 1 } })
  value.shape.secondary = { offsetX: -.25, offsetY: 0, width: 1.75, height: 1 }
  value.keycapStyle = profile === 'JEWEL'
    ? { profile, baseColor: '#303034', stoneColor: '#8A63A8' }
    : { profile, color: '#8C929A' }
  value.legend.text['top-left'] = 'TL'
  value.legend.text.center = profile
  value.legend.text['front-right'] = 'FR'
  value.legend.defaultSize = 1
  return value
}

it('centralizes the final stepped tokens', () => {
  expect(DEFAULT_RENDER_TOKENS.stepped).toEqual({ depthX: .010, depthY: .020, wallShadowStrength: .14 })
})

it('leaves stepped=false compound rendering on the ordinary deterministic path', () => {
  const value = key()
  const before = structuredClone(value)
  const visual = computeKeyVisual(value)
  expect(computeKeyVisual(structuredClone(value))).toEqual(visual)
  expect(visual.body).not.toHaveProperty('stepped')
  expect(value).toEqual(before)
})

it('builds Secondary lower and directional Primary wall as one shadow-colored lower plane', () => {
  const value = key()
  value.shape.stepped = true
  const visual = computeKeyVisual(value)
  if (visual.body.kind !== 'standard' || !visual.body.stepped) throw new Error()
  const stepped = visual.body.stepped
  expect(stepped.lowerColor).toBe(mixColor('#8C929A', '#000000', .14))
  expect(stepped.stepWall?.color).toBe(mixColor('#8C929A', '#000000', .14))
  expect(stepped.lowerColor).toBe(stepped.stepWall?.color)
  expect(stepped.upperColor).toBe(visual.body.baseColor)
  expect(stepped.upperShape).toEqual(computeSilhouette({ primary: { width: 1.25, height: 1 }, stepped: false },
    .025, .025, .05))
  expect(stepped.lowerShape.contours[0]).toContainEqual({ x: -.225, y: .025 })
  expect(stepped.stepWall!.offset.x).toBeCloseTo(Math.SQRT1_2 * .010)
  expect(stepped.stepWall!.offset.y).toBeCloseTo(Math.SQRT1_2 * .020)
  expect(stepped).not.toHaveProperty('primaryOutline')
  expect(visual.body.outer.contours[0]).toContainEqual({ x: -.225, y: .025 })
  expect(visual.body.top.kind).toBe('silhouette')
  if (visual.body.top.kind !== 'silhouette') throw new Error()
  expect(visual.body.top.silhouette.contours[0].every(point => point.x >= .125 && point.x <= 1.125)).toBe(true)
})

it('changes Secondary lower and Primary wall together from one wallShadowStrength', () => {
  const value = key(); value.shape.stepped = true
  const tokens = { ...DEFAULT_RENDER_TOKENS,
    stepped: { ...DEFAULT_RENDER_TOKENS.stepped, wallShadowStrength: .37 } }
  const body = computeKeyVisual(value, tokens).body
  if (body.kind !== 'standard' || !body.stepped) throw new Error()
  expect(body.stepped.lowerColor).toBe(mixColor('#8C929A', '#000000', .37))
  expect(body.stepped.lowerColor).toBe(body.stepped.stepWall?.color)
  expect(body.stepped).not.toHaveProperty('primaryOutline')
})

it('derives stepped colors from the existing resolved fallback without mutating invalid input', () => {
  const value = key()
  value.shape.stepped = true
  value.keycapStyle = { profile: 'DCS', color: 'invalid' }
  const before = structuredClone(value)
  const body = computeKeyVisual(value).body
  if (body.kind !== 'standard' || !body.stepped) throw new Error()
  expect(body.topColor).toEqual({ value: '#F5F3ED', usedFallback: true })
  expect(body.stepped.lowerColor).toBe(mixColor('#F5F3ED', '#000000', .14))
  expect(body.stepped.stepWall!.color).toBe(mixColor('#F5F3ED', '#000000', .14))
  expect(body.stepped.lowerColor).toBe(body.stepped.stepWall!.color)
  expect(value).toEqual(before)
})

it('keeps all 12-position Legend geometry on the Primary profile visual', () => {
  const steppedKey = key('DSA'); steppedKey.shape.stepped = true
  const primaryKey = structuredClone(steppedKey); primaryKey.shape.secondary = undefined; primaryKey.shape.stepped = false
  expect(computeKeyVisual(steppedKey).legends).toEqual(computeKeyVisual(primaryKey).legends)
})

it('falls back to ordinary rendering when stepped=true has no Secondary', () => {
  const value = key('FLAT')
  value.shape.secondary = undefined
  value.shape.stepped = true
  const ordinary = structuredClone(value); ordinary.shape.stepped = false
  const visual = computeKeyVisual(value)
  expect(visual).toEqual(computeKeyVisual(ordinary))
  expect(visual.body).not.toHaveProperty('stepped')
})

it.each([
  ['contains', { offsetX: -.25, offsetY: -.2, width: 1.5, height: 1.4 }, true],
  ['left', { offsetX: -.5, offsetY: 0, width: 1, height: 1 }, true],
  ['right', { offsetX: .5, offsetY: 0, width: 1, height: 1 }, true],
  ['up', { offsetX: 0, offsetY: -.5, width: 1, height: 1 }, true],
  ['down', { offsetX: 0, offsetY: .5, width: 1, height: 1 }, true],
  ['partial', { offsetX: .8, offsetY: .4, width: .8, height: .8 }, true],
  ['hidden', { offsetX: .25, offsetY: .25, width: .5, height: .5 }, false],
] as const)('renders %s Secondary deterministically without synthetic wall=%s', (_label, secondary, hasWall) => {
  const value = key(); value.shape.primary = { width: 1, height: 1 }
  value.shape.secondary = { ...secondary }; value.shape.stepped = true
  const before = structuredClone(value)
  const first = computeKeyVisual(value)
  const second = computeKeyVisual(value)
  if (first.body.kind !== 'standard' || !first.body.stepped) throw new Error()
  expect(first.body.stepped.lowerShape.contours.length).toBeGreaterThan(0)
  expect(first.body.stepped.stepWall !== undefined).toBe(hasWall)
  expect(second).toEqual(first)
  expect(value).toEqual(before)
})

it.each(['DCS', 'DOYS', 'LAK', 'LCK'] as const)('applies the existing %s Profile visual only to Primary', profile => {
  const value = key(profile); value.shape.stepped = true
  const body = computeKeyVisual(value).body
  if (body.kind !== 'standard' || !body.stepped) throw new Error()
  expect(body.stepped.upperShape.contours[0].every(point => point.x >= 0 && point.x <= 1.25)).toBe(true)
  if (profile === 'DOYS' || profile === 'LAK') expect(body.relief?.kind).toBe('raised')
  if (profile === 'LCK') expect(body.relief?.kind).toBe('concave-spherical')
})

it('uses the generic stepped structure for JEWEL and preserves its Primary content', () => {
  const value = key('JEWEL'); value.shape.stepped = true
  const primary = structuredClone(value); primary.shape.secondary = undefined; primary.shape.stepped = false
  const body = computeKeyVisual(value).body, ordinary = computeKeyVisual(primary).body
  if (body.kind !== 'jewel' || ordinary.kind !== 'jewel' || !body.stepped) throw new Error()
  expect(body.top).toEqual(ordinary.top)
  expect(body.rim).toEqual(ordinary.rim)
  expect(body.stone).toEqual(ordinary.stone)
  expect(body.primaryTop).toEqual(ordinary.primaryTop)
  expect(body.stepped.lowerColor).toBe(mixColor('#303034', '#000000', .14))
  expect(body.stepped.lowerColor).toBe(body.stepped.stepWall?.color)
})

it('keeps position and normalized rotation outside local stepped geometry', () => {
  const value = { ...key(), rotation: -345 }; value.shape.stepped = true
  const before = structuredClone(value)
  const visual = computeKeyVisual(value)
  expect(visual.position).toEqual({ x: 2, y: 3 })
  expect(visual.rotation).toBe(15)
  expect(computeKeyVisual(value)).toEqual(visual)
  expect(value).toEqual(before)
})
