import { expect, it } from 'vitest'
import { createDefaultKey } from '../model/defaults'
import type { StandardKeycapProfile } from '../model/layout'
import { computeKeyVisual } from './keyVisual'
import { DEFAULT_RENDER_TOKENS } from './tokens'
import { computeTopHighlight, normalizeLightDirection } from './profileVisual'
import type { RenderTokens } from './types'

const added = ['DCS', 'OEM', 'DSA', 'SA', 'CHICKLET', 'FLAT'] as const
function freeze<T>(v: T): T {
  if (v && typeof v === 'object') { Object.values(v).forEach(freeze); Object.freeze(v) }
  return v
}
function fixture(profile: StandardKeycapProfile) {
  const k = createDefaultKey({ id: profile, profile, position: { x: -2, y: 3 }, primary: { width: 1.25, height: 1 } })
  k.keycapStyle = { profile, color: '#8C929A' }
  k.legend.text.center = 'A'; k.legend.text['front-center'] = 'front'
  return k
}
it.each(added)('%s gets only a left-top highlight, without geometry or legend changes', profile => {
  const k = freeze(fixture(profile)), before = structuredClone(k)
  const tokens = freeze(structuredClone(DEFAULT_RENDER_TOKENS))
  const unlit = { ...tokens, topHighlights: { standard: { strength: 0, width: .008 }, lowProfile: { strength: 0, width: .005 } } }
  const a = computeKeyVisual(k, unlit), b = computeKeyVisual(k, tokens)
  if (b.body.kind !== 'standard') throw new Error()
  const h = b.body.topHighlight!
  const spec = ['CHICKLET', 'FLAT'].includes(profile) ? tokens.topHighlights.lowProfile : tokens.topHighlights.standard
  expect(h.strength).toBe(spec.strength)
  expect(h.width).toBe(spec.width)
  expect(h.shape).toEqual(b.body.top)
  expect(h.color).not.toBe('#FFFFFF')
  expect(h.direction).toEqual(normalizeLightDirection({ x: -1, y: -1 }))
  expect(h.offset).toEqual({ x: h.direction.x * h.width, y: h.direction.y * h.width })
  expect({ ...b, body: { ...b.body, topHighlight: undefined } }).toEqual(a)
  expect(computeKeyVisual(k, tokens)).toEqual(b)
  expect(k).toEqual(before)
})
it.each(['DOYS', 'LAK', 'LCK'] as const)('%s ignores the new Standard highlight tokens', profile => {
  const k = fixture(profile)
  const tokens = structuredClone(DEFAULT_RENDER_TOKENS)
  tokens.topHighlights.standard = { strength: .9, width: .3 }
  tokens.topHighlights.lowProfile = { strength: .8, width: .2 }
  expect(computeKeyVisual(k, tokens)).toEqual(computeKeyVisual(k))
  const b = computeKeyVisual(k).body
  if (b.kind !== 'standard') throw new Error()
  expect(b.topHighlight).toBeUndefined()
  if (profile === 'LCK') expect(b.relief?.kind).toBe('concave-spherical')
  else {
    if (b.relief?.kind !== 'raised') throw new Error()
    expect(b.relief.highlight!.strength).toBe(.12)
    expect(b.relief.highlight!.width).toBe(.010)
  }
})
it.each(['DCS', 'OEM', 'SA'] as const)('%s highlight follows every row and keeps unset -> R1 fallback', profile => {
  const k = fixture(profile), unset = computeKeyVisual(k)
  k.keycapStyle.profileRow = 1
  expect(computeKeyVisual(k)).toEqual(unset)
  for (const row of Object.keys(DEFAULT_RENDER_TOKENS.rows[profile]).map(Number)) {
    k.keycapStyle.profileRow = row
    const b = computeKeyVisual(k).body
    if (b.kind !== 'standard' || b.top.kind !== 'silhouette') throw new Error()
    expect(b.topHighlight!.shape).toEqual(b.top)
    expect(Math.min(...b.top.silhouette.contours.flat().map(p => p.y))).toBeCloseTo(b.primaryTop.minY)
  }
})
it('DSA highlight follows its unchanged -0.030u Top and ISO uses the same six-corner union', () => {
  const k = fixture('DSA'); k.shape.primary = { width: 1.25, height: 2 }
  k.shape.secondary = { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }
  const b = computeKeyVisual(k).body
  if (b.kind !== 'standard' || b.top.kind !== 'silhouette') throw new Error()
  expect(b.profile.topShiftY).toBe(-.030)
  expect(b.top.silhouette.contours[0]).toHaveLength(6)
  expect(b.topHighlight!.shape).toEqual(b.top)
})
it.each([{ x: -1, y: -1 }, { x: 1, y: 0 }, { x: 0, y: -1 }])('shared Top helper derives offsets from light %j', direction => {
  const tokens: RenderTokens = { ...DEFAULT_RENDER_TOKENS, lighting: { direction } }
  for (const profile of ['DCS', 'CHICKLET', 'DOYS', 'LAK'] as const) {
    const b = computeKeyVisual(fixture(profile), tokens).body
    if (b.kind !== 'standard') throw new Error()
    const h = b.relief?.kind === 'raised' ? b.relief.highlight! : b.topHighlight!
    expect(h.direction).toEqual(normalizeLightDirection(direction))
    expect(h).toEqual(computeTopHighlight(h.shape, b.topColor.value, h, direction))
  }
})
