import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { computeKeyVisual } from '../../../core/rendering/keyVisual'
import { DEFAULT_RENDER_TOKENS } from '../../../core/rendering/tokens'
import { normalizeLightDirection } from '../../../core/rendering/profileVisual'
import type { RenderTokens } from '../../../core/rendering/types'
import { LayoutArtwork } from './LayoutArtwork'
import { StandardKeyVisual } from './StandardKeyVisual'
import { createTopHighlightComparisonCase, createJewelBrassComparisonCase, createJewelStoneComparisonCase,
  SHOWCASE_BASELINE_RENDER_TOKENS } from './showcaseFixtures'

const top = createTopHighlightComparisonCase(), brass = createJewelBrassComparisonCase()
const render = (layout = top.layout, tokens: RenderTokens = DEFAULT_RENDER_TOKENS, ns = 'lighting') =>
  renderToStaticMarkup(<svg><LayoutArtwork visual={computeLayoutVisual(layout, { tokens })} resourceNamespace={ns} /></svg>)
it.each(['DCS', 'OEM', 'DSA', 'SA', 'CHICKLET', 'FLAT'])('%s draws a partial Top highlight before solid Top and Legend', profile => {
  const k = top.layout.keys.find(k => k.keycapStyle.profile === profile)!
  const svg = render({ ...top.layout, keys: [k] })
  expect(svg.match(/data-top-highlight/g)).toHaveLength(1)
  expect(svg.match(/ stroke=/g)).toHaveLength(1)
  expect(svg).not.toMatch(/data-top-outline|data-raised-wall|filter|blur/)
  const paths = svg.match(/<path[^>]*>/g)!
  expect(paths.at(-2)).toContain('data-top-highlight')
  expect(paths.at(-1)).toContain('fill="#8C929A"')
  expect(svg.indexOf('data-top-highlight')).toBeLessThan(svg.indexOf('data-layer="legends"'))
})
it.each(['DOYS', 'LAK', 'LCK'])('%s SVG remains exactly the same as the promoted Baseline', profile => {
  const layout = { ...top.layout, keys: top.layout.keys.filter(k => k.keycapStyle.profile === profile) }
  expect(render(layout)).toBe(render(layout, SHOWCASE_BASELINE_RENDER_TOKENS))
  if (profile === 'LCK') {
    expect(render(layout)).not.toMatch(/data-top-highlight|data-raised-highlight/)
    expect(render(layout)).toContain('data-lck-concavity')
  }
})
it('React uses supplied Pure Top highlight values without recalculating geometry', () => {
  const b = computeKeyVisual(top.layout.keys[0]).body
  if (b.kind !== 'standard') throw new Error()
  b.topHighlight!.offset = { x: -.021, y: -.032 }
  b.topHighlight!.color = '#ABCDEF'
  const before = structuredClone(b)
  const svg = renderToStaticMarkup(<svg><StandardKeyVisual visual={b} surfaceId="unused" /></svg>)
  expect(svg).toContain('fill="#ABCDEF" transform="translate(-0.021 -0.032)"')
  expect(b).toEqual(before)
})
it.each([0, 1, 2])('JEWEL base %s preserves promoted subdued brass lighting and geometry', index => {
  const k = brass.layout.keys[index], before = structuredClone(k)
  const a = computeKeyVisual(k, SHOWCASE_BASELINE_RENDER_TOKENS).body, b = computeKeyVisual(k).body
  if (a.kind !== 'jewel' || b.kind !== 'jewel') throw new Error()
  expect(b.rim.color).toBe('#A88B3D')
  expect(a.rim.color).toBe('#A88B3D')
  const h = b.rim.lighting!
  expect(h.highlightColor).toBe('#B29954')
  expect(h.shadowColor).toBe('#8A7232')
  expect(h.highlightStrength).toBe(.12)
  expect(h.shadowStrength).toBe(.18)
  expect(h.direction).toEqual(normalizeLightDirection({ x: -1, y: -1 }))
  expect(h.gradient).toEqual({ start: { x: 0, y: 0 }, end: { x: 1, y: 1 } })
  expect(h.stops).toEqual([{ offset: 0, color: '#B29954' }, { offset: .5, color: '#A88B3D' }, { offset: 1, color: '#8A7232' }])
  expect(b.rim).toEqual(a.rim)
  expect(b.outer).toEqual(a.outer)
  expect(b.top).toEqual(a.top)
  expect(b.stone.center).toEqual(a.stone.center)
  expect({ ...b.stone.specular, radiusX: a.stone.specular!.radiusX,
    radiusY: a.stone.specular!.radiusY }).toEqual(a.stone.specular)
  expect(computeKeyVisual(k).body).toEqual(b)
  expect(k).toEqual(before)
})
it.each(createJewelStoneComparisonCase().layout.keys)('gloss for $id remains unchanged from the promoted Baseline', k => {
  const a = computeKeyVisual(k, SHOWCASE_BASELINE_RENDER_TOKENS).body, b = computeKeyVisual(k).body
  if (a.kind !== 'jewel' || b.kind !== 'jewel') throw new Error()
  expect(b.stone.gloss).toEqual(a.stone.gloss)
  expect({ ...b.stone, specular: a.stone.specular }).toEqual(a.stone)
})
it('brass shading follows the common light and supports a flat-color preset', () => {
  const tokens = structuredClone(DEFAULT_RENDER_TOKENS)
  tokens.lighting.direction = { x: 1, y: 0 }
  const k = brass.layout.keys[0], b = computeKeyVisual(k, tokens).body
  if (b.kind !== 'jewel') throw new Error()
  expect(b.rim.lighting!.gradient).toEqual({ start: { x: 1, y: .5 }, end: { x: 0, y: .5 } })
  tokens.jewel.goldRim.highlightStrength = 0; tokens.jewel.goldRim.shadowStrength = 0
  const flat = computeKeyVisual(k, tokens).body
  if (flat.kind !== 'jewel') throw new Error()
  expect(flat.rim.lighting).toBeUndefined()
  expect(render(brass.layout, tokens)).not.toContain('gold-rim')
})
it('brass gradients are namespaced, use Pure colors, and stay behind stone and Legend', () => {
  const layout = structuredClone(brass.layout)
  layout.keys.forEach(k => { k.legend.text.center = 'J' })
  const svg = render(layout), other = render(layout, DEFAULT_RENDER_TOKENS, 'second')
  const ids = (s: string) => [...s.matchAll(/ id="([^"]+)"/g)].map(m => m[1])
  expect(ids(svg)).toHaveLength(12)
  expect(new Set([...ids(svg), ...ids(other)]).size).toBe(24)
  for (const id of ids(svg)) expect(svg).toContain('url(#' + id + ')')
  expect(svg.match(/<linearGradient/g)).toHaveLength(3)
  expect(svg).toContain('x1="0" y1="0" x2="1" y2="1"')
  expect(svg).toContain('stop-color="#B29954"')
  expect(svg).toContain('stop-color="#A88B3D"')
  expect(svg).toContain('stop-color="#8A7232"')
  expect(svg.indexOf('stroke="url(#')).toBeLessThan(svg.indexOf('<ellipse'))
  expect(svg.lastIndexOf('<ellipse')).toBeLessThan(svg.indexOf('data-layer="legends"'))
  expect(svg).not.toMatch(/filter|blur/)
  expect(render(layout)).toBe(svg)
})
it('new highlight and brass tokens cannot mutate the fixed Baseline', () => {
  const snapshot = structuredClone(SHOWCASE_BASELINE_RENDER_TOKENS), before = render(brass.layout, snapshot)
  expect(SHOWCASE_BASELINE_RENDER_TOKENS.jewel.goldRim).not.toBe(DEFAULT_RENDER_TOKENS.jewel.goldRim)
  expect(SHOWCASE_BASELINE_RENDER_TOKENS.topHighlights.standard).not.toBe(DEFAULT_RENDER_TOKENS.topHighlights.standard)
  const tokens = structuredClone(DEFAULT_RENDER_TOKENS)
  tokens.jewel.goldRim.baseColor = '#765432'
  tokens.jewel.gloss.majorSize = .6
  tokens.topHighlights.standard.strength = .3
  render(brass.layout, tokens); render(top.layout, tokens)
  expect(SHOWCASE_BASELINE_RENDER_TOKENS).toEqual(snapshot)
  expect(render(brass.layout, SHOWCASE_BASELINE_RENDER_TOKENS)).toBe(before)
})
it('comparison fixtures cover all nine profiles and all three base tones without changing size', () => {
  expect(top.layout.keys.map(k => k.keycapStyle.profile)).toEqual(['DCS', 'OEM', 'DSA', 'SA', 'CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK'])
  expect(new Set(top.layout.keys.map(k => k.keycapStyle.profile === 'JEWEL' ? '' : k.keycapStyle.color)).size).toBe(1)
  expect(brass.layout.keys).toHaveLength(3)
  expect(new Set(brass.layout.keys.map(k => k.keycapStyle.profile === 'JEWEL' ? k.keycapStyle.baseColor : '')).size).toBe(3)
  for (const k of [...top.layout.keys, ...brass.layout.keys]) expect(k.shape.primary).toEqual({ width: 1, height: 1 })
})
