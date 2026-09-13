import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { computeKeyVisual } from '../../../core/rendering/keyVisual'
import { DEFAULT_RENDER_TOKENS } from '../../../core/rendering/tokens'
import type { RenderTokens } from '../../../core/rendering/types'
import { LayoutArtwork } from './LayoutArtwork'
import { JewelKeyVisual } from './JewelKeyVisual'
import { silhouettePath } from './silhouettePath'
import { RenderingShowcase } from './RenderingShowcase'
import { createJewelDetailCases, createJewelStoneComparisonCase, createShowcaseCases, SHOWCASE_BASELINE_RENDER_TOKENS } from './showcaseFixtures'

const item = createJewelStoneComparisonCase()
const render = (tokens: RenderTokens = DEFAULT_RENDER_TOKENS, namespace = 'jewel') =>
  renderToStaticMarkup(<LayoutArtwork visual={computeLayoutVisual(item.layout, { tokens })} resourceNamespace={namespace} />)
for (const role of ['specular', 'gloss'] as const) {
  it(role + ' ellipse uses Pure radii, center and orientation even for independent supplied values', () => {
    const visual = computeKeyVisual(item.layout.keys[0]).body
    if (visual.kind !== 'jewel') throw new Error()
    const r = visual.stone[role]!
    r.center = { x: .21, y: .23 }; r.radiusX = .07; r.radiusY = .02; r.orientation = 31
    const before = structuredClone(visual)
    const svg = renderToStaticMarkup(<JewelKeyVisual visual={visual} stoneId="stone" glossId="gloss" specularId="specular" rimId="rim" />)
    const ellipse = svg.match(new RegExp('<ellipse data-jewel-' + role + '=""[^>]+'))![0]
    expect(ellipse).toContain('cx="0.21" cy="0.23" rx="0.07" ry="0.02"')
    expect(ellipse).toContain('transform="rotate(31 0.21 0.23)"')
    expect(ellipse).toContain('fill="url(#' + role + ')"')
    expect(ellipse).not.toMatch(/stroke|filter/)
    expect(visual).toEqual(before)
  })
}
it('SVG shifts only rim and stone and paints all legends last', () => {
  const k = structuredClone(item.layout.keys[0]); k.legend.text.center = 'J'
  const v = computeKeyVisual(k), a = computeKeyVisual(k, SHOWCASE_BASELINE_RENDER_TOKENS)
  if (v.body.kind !== 'jewel' || a.body.kind !== 'jewel') throw new Error()
  const svg = renderToStaticMarkup(<LayoutArtwork visual={{ ...computeLayoutVisual(item.layout), keys: [v] }} resourceNamespace="order" />)
  const paths = svg.match(/<path [^>]+/g)!
  expect(paths[0]).toContain('d="' + silhouettePath(a.body.outer) + '"')
  expect(paths[1]).toContain('data-jewel-outer-outline')
  expect(paths[1]).toContain('d="' + silhouettePath(v.body.outer) + '"')
  expect(paths[2]).toContain('d="' + silhouettePath(a.body.top) + '"')
  expect(paths[3]).toContain('d="' + silhouettePath(v.body.rim.silhouette) + '"')
  expect(paths[1]).toContain('stroke="#000000" stroke-width="0.015" stroke-opacity="0.28"')
  expect(svg).toContain('cx="0.5" cy="0.47"')
  expect(svg.lastIndexOf('<ellipse')).toBeLessThan(svg.indexOf('data-layer="legends"'))
  expect(v.legends).toEqual(a.legends)
  expect(svg).not.toMatch(/filter|blur/)
})
it('reflection gradients have unique namespaced IDs and soft transparent edges', () => {
  const a = render(DEFAULT_RENDER_TOKENS, 'a'), b = render(DEFAULT_RENDER_TOKENS, 'b')
  const ids = (s: string) => [...s.matchAll(/ id="([^"]+)"/g)].map(m => m[1])
  expect(ids(a)).toHaveLength(12)
  expect(new Set([...ids(a), ...ids(b)]).size).toBe(24)
  const reflections = [...a.matchAll(/<radialGradient id="[^"]+stone-(?:gloss|specular)"[^>]*>(.*?)<\/radialGradient>/g)]
  expect(reflections).toHaveLength(6)
  for (const match of reflections) expect(match[1]).toContain('offset="1" stop-color="#FFFFFF" stop-opacity="0"')
  for (const id of ids(a)) expect(a).toContain('url(#' + id + ')')
  expect(render(DEFAULT_RENDER_TOKENS, 'a')).toBe(a)
})
it('Phase 8A Final Baseline preserves current JEWEL tokens independently', () => {
  const snapshot = structuredClone(SHOWCASE_BASELINE_RENDER_TOKENS)
  const old = render(SHOWCASE_BASELINE_RENDER_TOKENS)
  const tokens = structuredClone(DEFAULT_RENDER_TOKENS)
  tokens.jewel.contentShiftY = -.01
  for (const role of ['specular', 'gloss'] as const) {
    tokens.jewel[role] = { strength: .1, majorSize: .2, aspectRatio: .8, radialOffset: .3,
      orientation: 'tangent', fade: { midOffset: .7, midOpacity: .1 } }
    expect(SHOWCASE_BASELINE_RENDER_TOKENS.jewel[role]).not.toBe(DEFAULT_RENDER_TOKENS.jewel[role])
  }
  expect(render(tokens)).not.toBe(old)
  expect(old).toContain('data-jewel-outer-outline')
  expect(render()).toContain('data-jewel-outer-outline')
  expect(render(SHOWCASE_BASELINE_RENDER_TOKENS)).toBe(old)
  expect(SHOWCASE_BASELINE_RENDER_TOKENS).toEqual(snapshot)
})
it.each([0, 1, 2])('stone %s matches the Phase 8A Final Baseline', index => {
  const k = item.layout.keys[index], a = computeKeyVisual(k, SHOWCASE_BASELINE_RENDER_TOKENS).body, b = computeKeyVisual(k).body
  if (a.kind !== 'jewel' || b.kind !== 'jewel') throw new Error()
  expect(b.stone.surface).toEqual(a.stone.surface)
  expect(b.stoneColor).toEqual(a.stoneColor)
  expect(b.stone.radiusX).toBe(a.stone.radiusX)
  expect(b.stone.radiusY).toBe(a.stone.radiusY)
  expect(b.rim.color).toBe('#A88B3D')
  expect(a.rim.color).toBe('#A88B3D')
  expect(b.rim).toEqual(a.rim)
  expect(b.rim.silhouette).toEqual(a.rim.silhouette)
  expect(b.rim.width).toBe(a.rim.width)
  expect(b.stone.gloss).toEqual(a.stone.gloss)
  expect(b.stone.specular).toEqual(a.stone.specular)
  expect(b.outerOutline).toEqual(a.outerOutline)
  expect(b).toEqual(a)
})
it('all non-JEWEL Showcase keys retain body geometry while only non-center Top Legends may move', () => {
  for (const c of createShowcaseCases()) for (const k of c.layout.keys) {
    if (k.keycapStyle.profile === 'JEWEL') continue
    const current = computeKeyVisual(k), baseline = computeKeyVisual(k, SHOWCASE_BASELINE_RENDER_TOKENS)
    if (current.body.kind !== 'standard' || baseline.body.kind !== 'standard') throw new Error()
    expect(current.body).toEqual(baseline.body)
    for (const legend of current.legends) {
      const before = baseline.legends.find(item => item.position === legend.position)!
      if (legend.position === 'center') {
        expect(legend.x).toBeCloseTo(before.x, 14)
        expect(legend.blockTop).toBeCloseTo(before.blockTop, 14)
      } else if (legend.position.startsWith('front-')) expect(legend).toEqual(before)
    }
  }
})
it('enlarged Showcase retains matching colors and sizes with separate mobile-friendly stone cards', () => {
  const cases = createJewelDetailCases()
  expect(cases).toHaveLength(3)
  cases.forEach((c, i) => {
    expect(c.layout.keys[0].shape).toEqual(item.layout.keys[i].shape)
    expect(c.layout.keys[0].keycapStyle).toEqual(item.layout.keys[i].keycapStyle)
    expect(c.layout.keys[0].position).toEqual({ x: 0, y: 0 })
  })
  const svg = renderToStaticMarkup(<RenderingShowcase />)
  expect(svg).toContain('id="jewel-detail-title"')
  expect(svg).toContain('jewel-detail-grid')
  expect(svg).toContain('id="profile-row-comparison-title"')
  expect(svg).toContain('id="raised-detail-title"')
  expect(svg).toContain('id="corner-legend-comparison-title"')
})
