import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { KeycapStyle } from '../../../core/model/layout'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { LayoutArtwork } from './LayoutArtwork'
import { resourceId } from './resourceId'
import { createDsaPositionComparisonCase, createJewelStoneComparisonCase, createLightingComparisonCases,
  createProfileRowComparisonCases, createShowcaseCases, SHOWCASE_BASELINE_RENDER_TOKENS } from './showcaseFixtures'
import { DEFAULT_RENDER_TOKENS } from '../../../core/rendering/tokens'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { silhouettePath } from './silhouettePath'

function fixture(profile: KeycapStyle['profile'] = 'DCS') {
  const layout = createDefaultLayout({ name: 'test' })
  layout.keys = [createDefaultKey({ id: 'key / <日本語> #😀', profile, primary: { width: 1, height: 1 }, position: { x: -2, y: 3 } })]
  return layout
}
function markup(profile: KeycapStyle['profile'], ns = 'one') {
  return renderToStaticMarkup(<LayoutArtwork visual={computeLayoutVisual(fixture(profile))} resourceNamespace={ns} />)
}
describe('React static artwork', () => {
  it.each(['DCS', 'OEM', 'DSA', 'SA', 'CHICKLET', 'FLAT', 'DOYS', 'LAK'] as const)('%s has a solid Top and no Standard gradient', p => {
    const svg = markup(p)
    expect(svg).not.toMatch(/Gradient|url\(#|data-top-outline/)
    expect(svg.match(/data-base-outline/g)).toHaveLength(1)
    if (['DCS', 'OEM', 'DSA', 'SA'].includes(p)) {
      expect(svg.match(/data-base-highlight/g)).toHaveLength(1)
      expect(svg.match(/data-base-shadow/g)).toHaveLength(1)
    } else {
      expect(svg).not.toMatch(/data-base-highlight|data-base-shadow/)
      expect(svg.match(/data-base-thickness/g)).toHaveLength(1)
    }
  })
  it('distinguishes full-surface LCK concavity from raised DOYS layers', () => {
    const lck = markup('LCK', 'relief')
    const doys = markup('DOYS', 'relief')
    expect(lck.match(/<stop /g)).toHaveLength(5)
    expect(lck).toContain('<linearGradient')
    expect(lck).toContain('data-lck-concavity')
    expect(lck).toContain('fill="url(#')
    expect(lck).not.toContain('<radialGradient')
    expect(doys.match(/data-raised-highlight/g)).toHaveLength(1)
    expect(doys).not.toContain('data-raised-separation')
    expect(doys).toContain('data-raised-wall')
    expect(doys).not.toMatch(/Gradient|url\(#|data-lck-concavity/)
    expect(lck).not.toBe(doys)
  })
  it.each(['DOYS', 'LAK'] as const)('%s draws its partial highlight behind the unchanged face and Legend', profile => {
    const layout = fixture(profile)
    layout.keys[0].legend.text.center = 'A'
    const svg = renderToStaticMarkup(<LayoutArtwork visual={computeLayoutVisual(layout)} resourceNamespace="raised-order" />)
    const wall = svg.indexOf('data-raised-wall')
    const highlight = svg.indexOf('data-raised-highlight')
    const legend = svg.indexOf('data-layer="legends"')
    expect(wall).toBeGreaterThanOrEqual(0)
    expect(highlight).toBeGreaterThan(wall)
    expect(legend).toBeGreaterThan(highlight)
    expect(svg.match(/ stroke=/g)).toHaveLength(1)
    expect(svg).not.toMatch(/data-top-outline|filter|blur/)
  })
  it('LCK keeps its specified color in the solid center fill', () => {
    const layout = fixture('LCK')
    layout.keys[0].keycapStyle = { profile: 'LCK', color: '#789ABC' }
    const body = computeLayoutVisual(layout).keys[0].body
    if (body.kind !== 'standard') throw new Error()
    expect(body.baseColor).toBe('#789ABC')
    expect(body.topColor.value).toBe('#789ABC')
    if (body.relief?.kind !== 'concave-spherical') throw new Error()
    expect(body.relief.stops[2]).toEqual({ offset: .5, color: '#789ABC' })
    const svg = renderToStaticMarkup(<LayoutArtwork visual={computeLayoutVisual(layout)} resourceNamespace="lck-color" />)
    expect(svg).toContain('stop-color="#789ABC"')
    expect(markup('FLAT')).not.toMatch(/Gradient|url\(#/)
  })
  it('JEWEL emits outer base, outline, top, gold rim, stone, gloss and specular in order', () => {
    const svg = markup('JEWEL')
    expect(svg.match(/<path /g)).toHaveLength(4)
    expect(svg.match(/data-jewel-outer-outline/g)).toHaveLength(1)
    expect(svg).toContain('gold-rim)" stroke-width="0.022"')
    expect(svg.match(/<ellipse/g)).toHaveLength(3)
    expect(svg.match(/<radialGradient/g)).toHaveLength(3)
    expect(svg).toContain('data-jewel-gloss')
    expect(svg).toContain('data-jewel-specular')
    expect(svg.indexOf('data-jewel-outer-outline')).toBeLessThan(svg.indexOf('fill="none" stroke="url(#'))
    expect(svg.indexOf('fill="none" stroke="url(#')).toBeLessThan(svg.indexOf('<ellipse'))
    expect(svg.indexOf('data-jewel-gloss')).toBeLessThan(svg.indexOf('data-jewel-specular'))
    expect(svg.match(/<linearGradient/g)).toHaveLength(1)
  })
  it('keeps JEWEL gloss and specular behind its center Legend', () => {
    const layout = fixture('JEWEL')
    layout.keys[0].legend.text.center = 'J'
    const svg = renderToStaticMarkup(<LayoutArtwork visual={computeLayoutVisual(layout)} resourceNamespace="jewel-order" />)
    const stone = svg.indexOf('<ellipse')
    const gloss = svg.indexOf('data-jewel-gloss')
    const specular = svg.indexOf('data-jewel-specular')
    const legend = svg.indexOf('<text')
    expect(stone).toBeGreaterThanOrEqual(0)
    expect(gloss).toBeGreaterThan(stone)
    expect(specular).toBeGreaterThan(gloss)
    expect(legend).toBeGreaterThan(specular)
    expect(svg).not.toMatch(/filter|blur/)
  })
  it('keeps the promoted JEWEL Baseline with tangential reflections and muted brass rim lighting', () => {
    const svg = renderToStaticMarkup(<LayoutArtwork visual={computeLayoutVisual(fixture('JEWEL'),
      { tokens: SHOWCASE_BASELINE_RENDER_TOKENS })} resourceNamespace="jewel-baseline" />)
    expect(svg.match(/<radialGradient/g)).toHaveLength(3)
    expect(svg.match(/<ellipse/g)).toHaveLength(3)
    expect(svg).toContain('data-jewel-gloss')
    expect(svg).toContain('data-jewel-specular')
    expect(svg).toContain('stone-specular')
    expect(svg).toContain('stroke="url(#')
    expect(svg).toContain('stop-color="#A88B3D"')
    expect(svg.match(/<linearGradient/g)).toHaveLength(1)
  })
  it.each(['DCS', 'OEM', 'SA'] as const)('%s unset row markup is identical to explicit R1 without changing the model', profile => {
    const unset = fixture(profile)
    const explicit = fixture(profile)
    explicit.keys[0].keycapStyle.profileRow = 1
    const before = structuredClone(unset)
    const render = (layout: ReturnType<typeof fixture>) => renderToStaticMarkup(<LayoutArtwork
      visual={computeLayoutVisual(layout)} resourceNamespace="row-fallback" />)
    expect(render(unset)).toBe(render(explicit))
    expect(unset.keys[0].keycapStyle.profileRow).toBeUndefined()
    expect(unset).toEqual(before)
  })
  it('emits the DSA -0.030u Top shift into SVG in both Revised and the promoted Baseline', () => {
    const layout = fixture('DSA')
    const revised = computeLayoutVisual(layout)
    const baseline = computeLayoutVisual(layout, { tokens: SHOWCASE_BASELINE_RENDER_TOKENS })
    const revisedBody = revised.keys[0].body, baselineBody = baseline.keys[0].body
    if (revisedBody.kind !== 'standard' || baselineBody.kind !== 'standard'
      || revisedBody.top.kind !== 'silhouette' || baselineBody.top.kind !== 'silhouette') throw new Error()
    const revisedPath = silhouettePath(revisedBody.top.silhouette)
    const baselinePath = silhouettePath(baselineBody.top.silhouette)
    const revisedSvg = renderToStaticMarkup(<LayoutArtwork visual={revised} resourceNamespace="dsa-revised" />)
    const baselineSvg = renderToStaticMarkup(<LayoutArtwork visual={baseline} resourceNamespace="dsa-baseline" />)
    expect(revisedPath).toBe(baselinePath)
    expect(revisedSvg).toContain('d="' + revisedPath + '"')
    expect(baselineSvg).toContain('d="' + baselinePath + '"')
    expect(revisedBody.primaryTop.minY).toBeCloseTo(.125 - .030)
    expect(revisedBody.primaryTop).toEqual(baselineBody.primaryTop)
  })
  it('uses clockwise normalized rotation for body and legends', () => {
    const layout = fixture()
    layout.keys[0] = { ...layout.keys[0], rotation: -25 }
    layout.keys[0].legend.text.center = 'test'
    const svg = renderToStaticMarkup(<LayoutArtwork visual={computeLayoutVisual(layout)} resourceNamespace="rot" />)
    expect(svg.match(/translate\(-2 3\) rotate\(335\)/g)).toHaveLength(2)
    expect(svg.indexOf('data-layer="bodies"')).toBeLessThan(svg.indexOf('data-layer="legends"'))
  })
  it('uses text/tspan with literal text, preserved spaces and explicit line positions', () => {
    const layout = fixture(); layout.keys[0].legend.text.center = 'A  B\n<日本語>'
    layout.keys[0].legend.kleHtml = { center: '<b>unused</b>' }
    const svg = renderToStaticMarkup(<LayoutArtwork visual={computeLayoutVisual(layout)} resourceNamespace="text" />)
    expect(svg.match(/<tspan /g)).toHaveLength(2)
    expect(svg).toContain('A  B'); expect(svg).toContain('&lt;日本語&gt;')
    expect(svg).toContain('xml:space="preserve"'); expect(svg).toContain('white-space:pre')
    expect(svg).toContain('font-family="Helvetica, Arial, sans-serif"')
    expect(svg).not.toMatch(/unused|clipPath|foreignObject/)
  })
  it('renders the Pure-layer Front clamp without changing a non-Front requested size', () => {
    const layout = fixture()
    layout.keys[0] = { ...layout.keys[0], position: { x: 0, y: 0 } }
    layout.keys[0].legend.text['front-center'] = 'A\nB'
    layout.keys[0].legend.sizes['front-center'] = 9
    layout.keys[0].legend.text.center = 'C'
    layout.keys[0].legend.sizes.center = 9
    const visual = computeLayoutVisual(layout)
    const front = visual.keys[0].legends.find(item => item.position === 'front-center')!
    const center = visual.keys[0].legends.find(item => item.position === 'center')!
    expect(front.fontSize).toBeLessThan(center.fontSize)
    const svg = renderToStaticMarkup(<LayoutArtwork visual={visual} resourceNamespace="front" />)
    expect(svg).toContain('data-legend-position="front-center"')
    expect(svg).toContain('font-size="' + front.fontSize + '"')
    expect(svg).toContain('font-size="' + center.fontSize + '"')
  })
  it('owns neither root nor background nor viewport', () => {
    const svg = markup('DCS')
    expect(svg.startsWith('<g>')).toBe(true)
    expect(svg).not.toMatch(/<svg|<rect|viewBox|onPointer|scale\(/)
  })
  it('namespaces prevent collisions and references resolve within each artwork', () => {
    const a = markup('LCK', 'a /😀'), b = markup('LCK', 'a_😀')
    const ids = (s: string) => [...s.matchAll(/ id="([^"]+)"/g)].map(m => m[1])
    expect(ids(a)).toHaveLength(1); expect(ids(b)).toHaveLength(1)
    expect(new Set([...ids(a), ...ids(b)]).size).toBe(2)
    for (const s of [a, b]) for (const id of ids(s)) {
      expect(id).toMatch(/^[a-zA-Z][a-zA-Z0-9-]*$/)
      expect(s).toContain('url(#' + id + ')')
    }
  })
  it('encoding distinguishes punctuation, delimiters, Unicode and lone surrogates', () => {
    const values = ['', '-', '/', '_', '日本語', '😀', '\ud800', '\ud801', 'a-b', 'ab']
    const ids = values.flatMap(ns => values.map(id => resourceId(ns, id, 'concavity')))
    expect(new Set(ids).size).toBe(values.length ** 2)
  })
  it('same input and namespace yield identical markup across repeated renders', () => {
    expect(markup('JEWEL', 'repeat')).toBe(markup('JEWEL', 'repeat'))
  })
  it('uses deterministic, distinct and referenced resource IDs for JEWEL stone and gloss', () => {
    const svg = markup('JEWEL', 'jewel ids')
    const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map(match => match[1])
    expect(ids).toEqual([
      resourceId('jewel ids', 'key / <日本語> #😀', 'stone'),
      resourceId('jewel ids', 'key / <日本語> #😀', 'stone-gloss'),
      resourceId('jewel ids', 'key / <日本語> #😀', 'stone-specular'),
      resourceId('jewel ids', 'key / <日本語> #😀', 'gold-rim'),
    ])
    expect(new Set(ids)).toHaveLength(4)
    for (const id of ids) expect(svg).toContain('url(#' + id + ')')
  })
  it('showcase fixtures satisfy Formal Model without semantic errors', () => {
    for (const item of createShowcaseCases()) {
      const result = validateKeyboardLayout(item.layout)
      expect(result.filter(issue => issue.severity === 'error'), item.title).toEqual([])
    }
  })
  it('showcase has all nine Standard profiles at 1u, 1.25u, 2u and rotated 1u plus a same-color relief comparison', () => {
    const cases = createShowcaseCases()
    const shapeCase = cases.find(item => item.title.startsWith('Profile shape / relief comparison'))!
    const profiles = ['DCS', 'OEM', 'DSA', 'SA', 'CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK'] as const
    expect(shapeCase.layout.keys).toHaveLength(profiles.length * 4)
    for (const profile of profiles) {
      const keys = shapeCase.layout.keys.filter(key => key.keycapStyle.profile === profile)
      expect(keys.map(key => key.shape.primary.width)).toEqual([1, 1.25, 2, 1])
      expect(keys.map(key => key.rotation)).toEqual([0, 0, 0, 25])
    }
    const reliefCase = cases.find(item => item.title.startsWith('Shared lighting relief:'))!
    expect(reliefCase.layout.keys.map(key => key.keycapStyle.profile)).toEqual(['DSA', 'DOYS', 'LAK', 'LCK'])
    expect(new Set(reliefCase.layout.keys.map(key => key.keycapStyle.profile === 'JEWEL' ? '' : key.keycapStyle.color)).size).toBe(1)
  })
  it('showcase Profile Row comparisons include unset before every supported explicit row', () => {
    const cases = createProfileRowComparisonCases()
    expect(cases.map(item => item.title)).toEqual(['DCS / Profile Row', 'OEM / Profile Row', 'SA / Profile Row'])
    expect(cases.map(item => item.layout.keys.length)).toEqual([6, 5, 5])
    for (const item of cases) {
      const [unset, r1] = item.layout.keys
      expect(unset.keycapStyle.profileRow).toBeUndefined()
      expect(r1.keycapStyle.profileRow).toBe(1)
      const revised = computeLayoutVisual(item.layout)
      const baseline = computeLayoutVisual(item.layout, { tokens: SHOWCASE_BASELINE_RENDER_TOKENS })
      expect(revised.keys[0].body).toEqual(revised.keys[1].body)
      expect(baseline.keys[0].body).toEqual(baseline.keys[1].body)
    }
  })
  it('showcase has same-input DSA and light/mid/dark JEWEL Final Baseline comparisons', () => {
    const dsa = createDsaPositionComparisonCase()
    expect(dsa.layout.keys).toHaveLength(1)
    expect(dsa.layout.keys[0].keycapStyle.profile).toBe('DSA')
    const jewel = createJewelStoneComparisonCase()
    expect(jewel.layout.keys.map(key => key.shape.primary)).toEqual([
      { width: 1, height: 1 }, { width: 1, height: 1 }, { width: 1, height: 1 },
    ])
    expect(jewel.layout.keys.map(key => key.keycapStyle.profile === 'JEWEL' ? key.keycapStyle.baseColor : '')).toEqual([
      '#303034', '#303034', '#303034',
    ])
    expect(jewel.layout.keys.map(key => key.keycapStyle.profile === 'JEWEL' ? key.keycapStyle.stoneColor : '')).toEqual([
      '#D8C3E8', '#8A63A8', '#3B2948',
    ])
  })
  it('keeps an independent Phase 8A Final Baseline and provides light, mid and dark fixtures for all nine profiles', () => {
    const comparison = createLightingComparisonCases()
    expect(comparison.map(item => item.profile)).toEqual(['DCS', 'OEM', 'DSA', 'SA', 'CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK'])
    for (const item of comparison) {
      expect(item.layout.keys.map(key => key.keycapStyle.profile)).toEqual([item.profile, item.profile, item.profile])
      expect(item.layout.keys.map(key => key.keycapStyle.profile === 'JEWEL' ? '' : key.keycapStyle.color))
        .toEqual(['#F5F3ED', '#8C929A', '#30343B'])
      expect(validateKeyboardLayout(item.layout).filter(issue => issue.severity === 'error')).toEqual([])
    }
    expect(SHOWCASE_BASELINE_RENDER_TOKENS).not.toBe(DEFAULT_RENDER_TOKENS)
    expect(SHOWCASE_BASELINE_RENDER_TOKENS.profiles.DCS).not.toBe(DEFAULT_RENDER_TOKENS.profiles.DCS)
    expect(SHOWCASE_BASELINE_RENDER_TOKENS.baseRelief).toEqual({ lowProfileMode: 'lower-wall', depthX: .010,
      depthY: .025, depth: .018, shadowStrength: .10, highlightStrength: .07 })
    expect(SHOWCASE_BASELINE_RENDER_TOKENS.raisedRelief).toEqual({ mode: 'body-face', faceInset: .025,
      faceOffsetY: -.015, wallShadowStrength: .20, highlightStrength: .12, highlightWidth: .010 })
    expect(SHOWCASE_BASELINE_RENDER_TOKENS.profileRowFallbacks).toEqual({ DCS: 1, OEM: 1, SA: 1 })
    expect(SHOWCASE_BASELINE_RENDER_TOKENS.profiles.DSA.topShiftY).toBe(-.030)
    expect(SHOWCASE_BASELINE_RENDER_TOKENS.jewel.specular.strength).toBe(.48)
    expect(SHOWCASE_BASELINE_RENDER_TOKENS.jewel.gloss.strength).toBe(.13)
    expect(DEFAULT_RENDER_TOKENS.baseRelief.depth).toBeGreaterThan(0)
    expect(DEFAULT_RENDER_TOKENS.raisedRelief.faceInset).toBeGreaterThan(0)
    expect(DEFAULT_RENDER_TOKENS.profileRowFallbacks).toEqual({ DCS: 1, OEM: 1, SA: 1 })
  })
})
