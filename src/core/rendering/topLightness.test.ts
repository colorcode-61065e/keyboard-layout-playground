import { expect, it } from 'vitest'
import { createDefaultKey } from '../model/defaults'
import { darkenBaseColor, mixColor } from './color'
import { computeKeyVisual } from './keyVisual'
import { DEFAULT_RENDER_TOKENS } from './tokens'

const lightness = (color: string) => {
  const c = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255)
  return (Math.min(...c) + Math.max(...c)) / 2
}
const profiles = ['DCS', 'OEM', 'DSA', 'SA', 'DOYS', 'LAK', 'LCK', 'CHICKLET', 'FLAT'] as const
const sameColorProfiles = ['DOYS', 'LAK', 'LCK'] as const
const colors = ['#F5F3ED', '#8C929A', '#30343B']

it.each(['#F5F3ED', '#8C929A', '#30343B', '#285A80'])('darkens %s perceptually and deterministically', color => {
  const base = darkenBaseColor(color, .08)
  expect(lightness(base)).toBeLessThan(lightness(color))
  expect(base).toMatch(/^#[0-9A-F]{6}$/)
  expect(darkenBaseColor(color, .08)).toBe(base)
})

it.each(['#050505', '#04080C', '#080014'])('keeps very dark colors from collapsing abruptly to black: %s', color => {
  const base = darkenBaseColor(color, .08)
  expect(base).not.toBe('#000000')
  expect(lightness(base)).toBeLessThan(lightness(color))
})

it.each(profiles.flatMap(profile => colors.map(color => ({ profile, color }))))('$profile / $color uses the specified solid Top and profile color relation', ({ profile, color }) => {
  const k = createDefaultKey({ id: 'k', profile, position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
  k.keycapStyle = { profile, color }
  const b = computeKeyVisual(k).body
  if (b.kind !== 'standard') throw new Error()
  expect(b.topColor).toEqual({ value: color, usedFallback: false })
  expect(b.baseOutline).toEqual({ width: .015, color: '#000000', opacity: .28 })
  expect(b.baseRelief.shadowColor).toBe(mixColor(b.baseColor, '#000000', DEFAULT_RENDER_TOKENS.baseRelief.shadowStrength))
  if (b.baseRelief.kind === 'offset') expect(b.baseRelief.highlightColor).toBe(mixColor(b.baseColor, '#FFFFFF', DEFAULT_RENDER_TOKENS.baseRelief.highlightStrength))
  expect('surface' in b).toBe(false)
  expect('topOutline' in b).toBe(false)
  if (profile === 'DOYS' || profile === 'LCK') expect(b.top.kind).toBe('circle')
  if (sameColorProfiles.includes(profile as typeof sameColorProfiles[number])) {
    expect(b.baseColor).toBe(color)
    if (profile === 'LCK') {
      expect(b.relief?.kind).toBe('concave-spherical')
      if (b.relief?.kind !== 'concave-spherical') throw new Error()
      expect(b.relief.gradient).toEqual({ start: { x: 0, y: 0 }, end: { x: 1, y: 1 } })
      expect(b.relief.stops[2]).toEqual({ offset: .5, color })
    } else {
      expect(b.relief?.kind).toBe('raised')
      if (b.relief?.kind !== 'raised') throw new Error()
      expect(b.relief.wallColor).toBe(mixColor(color, '#000000', DEFAULT_RENDER_TOKENS.raisedRelief.wallShadowStrength))
      expect(b.relief.faceColor).toBe(color)
      expect(b.relief.highlight?.color).toBe(mixColor(color, '#FFFFFF', DEFAULT_RENDER_TOKENS.raisedRelief.highlightStrength))
      expect(b.relief.highlight?.width).toBe(DEFAULT_RENDER_TOKENS.raisedRelief.highlightWidth)
      expect(b.relief.highlight?.direction.x).toBeLessThan(0)
      expect(b.relief.highlight?.direction.y).toBeLessThan(0)
      expect(b.relief.highlight?.color).toMatch(/^#[0-9A-F]{6}$/)
      expect('highlightColor' in b.relief).toBe(false)
      expect('separationColor' in b.relief).toBe(false)
    }
  } else {
    expect(b.baseColor).toBe(darkenBaseColor(color, DEFAULT_RENDER_TOKENS.surface.baseShadowAmount))
    expect(lightness(b.baseColor)).toBeLessThan(lightness(b.topColor.value))
    expect(b.relief).toBeUndefined()
  }
})

it('resolves fallback before deriving either Standard color and never mutates input or geometry', () => {
  const k = createDefaultKey({ id: 'k', profile: 'DCS', position: { x: -1, y: 2 }, primary: { width: 1.25, height: 2 } })
  k.keycapStyle = { profile: 'DCS', color: 'invalid' }
  k.shape.secondary = { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }
  k.legend.text.center = 'A'
  const before = structuredClone(k)
  Object.freeze(k.keycapStyle)
  const current = computeKeyVisual(k)
  const other = computeKeyVisual(k, { ...DEFAULT_RENDER_TOKENS,
    surface: { ...DEFAULT_RENDER_TOKENS.surface, baseShadowAmount: .04 } })
  if (current.body.kind !== 'standard' || other.body.kind !== 'standard') throw new Error()
  expect(current.body.topColor).toEqual({ value: '#F5F3ED', usedFallback: true })
  expect(current.body.baseColor).toBe(darkenBaseColor('#F5F3ED', .08))
  expect({ ...current.body, baseColor: other.body.baseColor, baseRelief: other.body.baseRelief }).toEqual(other.body)
  expect(current.legends).toEqual(other.legends)
  expect(k).toEqual(before)
})

it.each(sameColorProfiles)('%s resolves fallback before preserving the same base and Top color and ignores baseShadowAmount', profile => {
  const k = createDefaultKey({ id: 'same', profile, position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
  k.keycapStyle = { profile, color: 'invalid' }
  const before = structuredClone(k)
  const b = computeKeyVisual(Object.freeze(k)).body
  const changedShadow = computeKeyVisual(k, { ...DEFAULT_RENDER_TOKENS,
    surface: { ...DEFAULT_RENDER_TOKENS.surface, baseShadowAmount: .2 } }).body
  if (b.kind !== 'standard') throw new Error()
  expect(b.topColor).toEqual({ value: '#F5F3ED', usedFallback: true })
  expect(b.baseColor).toBe('#F5F3ED')
  expect(changedShadow).toEqual(b)
  expect(k).toEqual(before)
})

it('JEWEL does not use the Standard base-shadow pipeline', () => {
  const k = createDefaultKey({ id: 'j', profile: 'JEWEL', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
  const visual = computeKeyVisual(k)
  expect(computeKeyVisual(k, { ...DEFAULT_RENDER_TOKENS,
    surface: { ...DEFAULT_RENDER_TOKENS.surface, baseShadowAmount: .2 } })).toEqual(visual)
  if (visual.body.kind !== 'jewel') throw new Error()
  expect(visual.body.topColor).toBe(mixColor('#303034', '#FFFFFF', .025))
})
