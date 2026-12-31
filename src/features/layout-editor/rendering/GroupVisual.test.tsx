import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { DEFAULT_RENDER_TOKENS } from '../../../core/rendering/tokens'
import type { GroupVisual as GroupVisualModel } from '../../../core/rendering/types'
import { GroupVisual } from './GroupVisual'
import { LayoutArtwork } from './LayoutArtwork'
import { RenderingShowcase } from './RenderingShowcase'
import { createGroupShowcaseCases, SHOWCASE_BASELINE_RENDER_TOKENS } from './showcaseFixtures'

const cases = createGroupShowcaseCases()
const render = (options: Parameters<typeof computeLayoutVisual>[1] = {}) => renderToStaticMarkup(<LayoutArtwork
  visual={computeLayoutVisual(cases.horizontal.layout, options)} resourceNamespace="groups" />)

it('stacks Group background, themed Key bodies, Group stroke/name, then all Legends', () => {
  const svg = render()
  expect(svg.indexOf('data-layer="group-backgrounds"')).toBeLessThan(svg.indexOf('data-layer="bodies"'))
  expect(svg.indexOf('data-layer="bodies"')).toBeLessThan(svg.indexOf('data-layer="groups"'))
  expect(svg.indexOf('data-layer="groups"')).toBeLessThan(svg.indexOf('data-layer="legends"'))
  expect(svg.indexOf('data-group-stroke')).toBeLessThan(svg.indexOf('data-group-name'))
  expect(svg.indexOf('data-group-name')).toBeLessThan(svg.indexOf('data-layer="legends"'))
  expect(svg).not.toMatch(/data-group-overlay|fill-opacity|mix-blend-mode|filter|blur|drop-shadow|linearGradient[^>]*group|radialGradient[^>]*group/)
})

it('renders rounded rect and label entirely from Pure values', () => {
  const visual: GroupVisualModel = {
    groupId: 'custom', bounds: { x: -1.2, y: .3, width: 4.5, height: 2.6, radius: .17 },
    fill: '#123456', stroke: '#654321', strokeWidth: .023, strokeOpacity: .71,
    keyTheme: { surfaceColor: { value: '#123456', usedFallback: false },
      textColor: { value: '#222222', usedFallback: false }, jewel: {
      baseColor: { value: '#123456', usedFallback: false }, stoneColor: { value: '#234567', usedFallback: false },
      rimColor: '#345678', glossColor: '#456789', specularColor: '#56789A' } },
    label: { text: 'Custom name', x: -.9, y: .55, fontSize: .24, color: '#222222',
      fontFamily: 'Helvetica, Arial, sans-serif', fontWeight: 400, fontStyle: 'normal',
      textAnchor: 'start', fontMetrics: { ascentEm: .9, descentEm: .2 } },
  }
  const before = structuredClone(visual)
  const svg = renderToStaticMarkup(<><GroupVisual visual={visual} layer="background" />
    <GroupVisual visual={visual} layer="foreground" /></>)
  expect(svg).toContain('x="-1.2" y="0.3" width="4.5" height="2.6" rx="0.17" ry="0.17"')
  expect(svg).toContain('data-group-background=""')
  expect(svg).toContain('fill="#123456"')
  expect(svg).toContain('fill="none" stroke="#654321" stroke-width="0.023" stroke-opacity="0.71"')
  // The baseline: .8 of the ascent (.9 of .24) below the y the name hangs from.
  const label = svg.match(/x="-0.9" y="([^"]+)" fill="#222222" font-size="0.24"/)!
  expect(Number(label[1])).toBeCloseTo(.55 + .8 * .9 * .24, 12)
  expect(svg).not.toContain('dominant-baseline')
  expect(svg).toContain('Custom name')
  expect(svg).toMatch(/<text data-group-name=""[^>]+font-variant="none"[^>]+font-variant-ligatures:none/)
  expect(visual).toEqual(before)
})

it('sets every text without ligatures, some of which are empty in Pixel', () => {
  const svg = renderToStaticMarkup(<LayoutArtwork visual={computeLayoutVisual(cases.horizontal.layout)} resourceNamespace="literal" />)
  const texts = svg.match(/<text [^>]+>/g)!
  expect(texts.some(text => text.includes('data-legend-position'))).toBe(true)
  expect(texts.some(text => text.includes('data-group-name'))).toBe(true)
  for (const text of texts) expect(text).toMatch(/ font-variant="none" .*font-variant-ligatures:none/)
})

it('uses the Pure-resolved Group Text Color for both name and member Legends', () => {
  const visual = computeLayoutVisual(cases.horizontal.layout)
  const svg = renderToStaticMarkup(<LayoutArtwork visual={visual} resourceNamespace="tone" />)
  const textColor = visual.groups[0].keyTheme.textColor.value
  expect(visual.groups[0].label?.color).toBe(textColor)
  expect(visual.keys.every(key => key.legends.every(legend => legend.color.value === textColor))).toBe(true)
  expect(svg).toMatch(new RegExp(`data-group-name=""[^>]+fill="${textColor}"`))
  expect((svg.match(new RegExp(`data-legend-position="center"[^>]+fill="${textColor}"`, 'g')) ?? [])).toHaveLength(4)
})

it('omits the complete Group layer when hidden', () => {
  expect(render({ showGroups: false })).not.toMatch(/data-layer="groups"|data-group-overlay|data-group-name/)
  const layout = structuredClone(cases.horizontal.layout); layout.editor.showGroups = false
  const svg = renderToStaticMarkup(<LayoutArtwork visual={computeLayoutVisual(layout)} resourceNamespace="hidden" />)
  expect(svg).not.toMatch(/data-layer="groups"|data-group-overlay|data-group-name/)
  expect(svg).toContain('data-layer="bodies"')
  expect(svg).toContain('data-layer="legends"')
})

it('preserves layout.groups array order for overlapping overlays', () => {
  const svg = renderToStaticMarkup(<LayoutArtwork visual={computeLayoutVisual(cases.adjacent.layout)} resourceNamespace="overlap" />)
  expect(svg.indexOf('data-group-id="first"')).toBeLessThan(svg.indexOf('data-group-id="second"'))
})

it('renders the Final Baseline and current renderer through the same themed-surface path', () => {
  const baseline = render({ tokens: SHOWCASE_BASELINE_RENDER_TOKENS })
  const current = render({ tokens: DEFAULT_RENDER_TOKENS })
  expect(baseline).toContain('data-group-background')
  expect(baseline).toContain('fill="#F2EDF7"')
  expect(baseline).toContain('data-group-stroke')
  expect(baseline).not.toContain('data-group-overlay')
  expect(current).toBe(baseline)
})

it('renders Group-themed Key fill with structural outline above it and Legend last', () => {
  const svg = render()
  expect(svg).toContain('fill="#F2EDF7"')
  expect(svg.indexOf('data-group-background')).toBeLessThan(svg.indexOf('data-layer="bodies"'))
  expect(svg.indexOf('data-base-outline')).toBeLessThan(svg.indexOf('data-group-stroke'))
  expect(svg.indexOf('data-group-stroke')).toBeLessThan(svg.indexOf('data-layer="legends"'))
  expect(svg).toMatch(/data-group-name=""[^>]+fill="#4A1084"/)
})

it('renders JEWEL base, stone, rim and reflections from the Group palette without changing stacking', () => {
  const currentVisual = computeLayoutVisual(cases.jewels.layout)
  const current = renderToStaticMarkup(<LayoutArtwork visual={currentVisual} resourceNamespace="group-jewel" />)
  const baseline = renderToStaticMarkup(<LayoutArtwork
    visual={computeLayoutVisual(cases.jewels.layout, { tokens: SHOWCASE_BASELINE_RENDER_TOKENS })}
    resourceNamespace="group-jewel" />)
  expect(current.indexOf('data-group-background')).toBeLessThan(current.indexOf('data-jewel-outer-outline'))
  expect(current.indexOf('data-jewel-specular')).toBeLessThan(current.indexOf('data-group-stroke'))
  expect(current.indexOf('data-group-stroke')).toBeLessThan(current.indexOf('data-layer="legends"'))
  expect(current).not.toContain('#A88B3D')
  expect(baseline).toBe(current)
  expect(current).toContain('data-jewel-outer-outline')
  expect(current).toContain('data-jewel-gloss')
  expect(current).toContain('data-jewel-specular')
})

it('Showcase covers the representative Group cases and visibility comparison', () => {
  expect(Object.values(cases).map(item => item.title)).toEqual([
    'Horizontal four-key Group', '2 × 3 Group', 'Rotated keys / horizontal World AABB',
    'Diagonal key placement / horizontal World AABB', 'One-key Group',
    'Group color: light / mid / dark', 'Adjacent Groups / array-order overlap',
    'Key color independence: white / blue / red / dark', 'Group theme across Profile structure',
    'DCS stepped / themed lower plane', 'Group themes: red / blue / green / purple',
    'JEWEL Group theme: red / blue / purple',
  ])
  const svg = renderToStaticMarkup(<RenderingShowcase />)
  expect(svg).toContain('id="group-visual-title"')
  expect(svg).toContain('Phase 8A Final Baseline / Current renderer')
  expect(svg).toContain('Key color independence: white / blue / red / dark')
  expect(svg).toContain('Group theme across Profile structure')
  expect(svg).toContain('JEWEL Group theme: red / blue / purple')
  expect(svg).toContain('showGroups = true / false')
  expect(svg).not.toMatch(/mix-blend-mode|multiply|screen/)
  for (const id of ['stepped-visual-title', 'corner-legend-comparison-title', 'focused-comparison-title',
    'jewel-detail-title', 'top-highlight-comparison-title', 'brass-comparison-title']) {
    expect(svg).toContain('id="' + id + '"')
  }
})
