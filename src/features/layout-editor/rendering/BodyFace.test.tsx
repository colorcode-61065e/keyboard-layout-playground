import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { DEFAULT_RENDER_TOKENS } from '../../../core/rendering/tokens'
import { LayoutArtwork } from './LayoutArtwork'
import { createRaisedDetailCases, SHOWCASE_BASELINE_RENDER_TOKENS } from './showcaseFixtures'

it.each((['DOYS', 'LAK'] as const).flatMap(profile => [1, 1.25, 2].map(width => ({ profile, width }))))(
  '$profile $width u draws one continuous body behind a smaller face, with lower base thickness', ({ profile, width }) => {
    const layout = createDefaultLayout({ name: 'wall' })
    layout.keys = [createDefaultKey({ id: 'k', profile, primary: { width, height: 1 }, position: { x: 0, y: 0 } })]
    const visual = computeLayoutVisual(layout), before = structuredClone(visual)
    const render = () => renderToStaticMarkup(<svg><LayoutArtwork visual={visual} resourceNamespace="wall" /></svg>)
    const svg = render()
    const layers = svg.match(/<(?:path|rect|circle)\b[^>]*>/g)!
    expect(layers).toHaveLength(6)
    expect(layers[0]).toContain('data-base-thickness')
    expect(layers[0]).toContain('transform="translate(0.01 0.025)"')
    expect(layers[2]).toContain('data-base-outline')
    expect(layers[3]).toContain('data-raised-wall')
    expect(layers[3]).not.toContain('transform')
    expect(layers[4]).toContain('data-raised-highlight')
    expect(layers[4]).toContain('transform="translate(-0.0070710678118654745 -0.0070710678118654745)"')
    expect(layers[5]).not.toContain('transform')
    expect(layers[5]).toContain('fill="#F5F3ED"')
    expect(layers[3]).not.toBe(layers[5])
    if (profile === 'LAK') {
      for (const layer of layers.slice(3)) {
        expect(layer.match(/M /g)).toHaveLength(1)
        expect(layer.match(/ Z/g)).toHaveLength(1)
        expect(layer.match(/ Q /g)).toHaveLength(4)
      }
    } else {
      const radius = (s: string) => Number(s.match(width === 1 ? / r="([^"]+)"/ : / rx="([^"]+)"/)![1])
      expect(radius(layers[3])).toBeCloseTo(.375)
      expect(radius(layers[4])).toBeCloseTo(.35)
      expect(radius(layers[5])).toBeCloseTo(.35)
    }
    expect(svg.match(/ stroke=/g)).toHaveLength(1)
    expect(svg).not.toMatch(/data-raised-separation|data-base-highlight|data-base-shadow|ellipse/)
    expect(render()).toBe(svg)
    expect(visual).toEqual(before)
  })
it('Baseline values and output are independent of production token edits', () => {
  const before = structuredClone(SHOWCASE_BASELINE_RENDER_TOKENS)
  const tokens = structuredClone(DEFAULT_RENDER_TOKENS)
  tokens.raisedRelief.faceInset = .04
  tokens.baseRelief.depthY = .08
  tokens.profiles.DOYS.topInsetX = .2
  for (const item of createRaisedDetailCases()) {
    const render = () => renderToStaticMarkup(<svg><LayoutArtwork visual={computeLayoutVisual(item.layout,
      { tokens: SHOWCASE_BASELINE_RENDER_TOKENS })} resourceNamespace="fixed" /></svg>)
    const baseline = render()
    const revised = renderToStaticMarkup(<svg><LayoutArtwork visual={computeLayoutVisual(item.layout,
      { tokens })} resourceNamespace="changed" /></svg>)
    expect(render()).toBe(baseline)
    expect(baseline).toContain('data-raised-highlight')
    expect(baseline).toContain('data-base-thickness')
    expect(baseline).toContain('data-raised-wall')
    expect(revised).not.toBe(baseline)
  }
  expect(SHOWCASE_BASELINE_RENDER_TOKENS).toEqual(before)
})
it('detail fixtures cover both raised profiles, all sizes and three colors', () => {
  const cases = createRaisedDetailCases()
  expect(cases).toHaveLength(2)
  for (const item of cases) {
    expect(item.layout.keys.map(k => k.shape.primary.width)).toEqual([1, 1.25, 2, 1, 1.25, 2, 1, 1.25, 2])
    expect(new Set(item.layout.keys.map(k => k.keycapStyle.profile))).toHaveLength(1)
  }
})

it.each(['CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK'] as const)('%s puts thickness behind the unchanged base face and outline', profile => {
  const layout = createDefaultLayout({ name: 'thin-base' })
  layout.keys = [createDefaultKey({ id: 'base', profile, primary: { width: 1, height: 1 }, position: { x: 0, y: 0 } })]
  const svg = renderToStaticMarkup(<svg><LayoutArtwork visual={computeLayoutVisual(layout)} resourceNamespace="base-order" /></svg>)
  const paths = svg.match(/<path\b[^>]*>/g)!
  const d = (path: string) => path.match(/ d="([^"]+)"/)![1]
  expect(paths[0]).toContain('data-base-thickness')
  expect(paths[0]).toContain('transform="translate(0.01 0.025)"')
  expect(d(paths[0])).toBe(d(paths[1]))
  expect(d(paths[1])).toBe(d(paths[2]))
  expect(paths[1]).not.toContain('transform')
  expect(paths[2]).toContain('data-base-outline')
  expect(paths[2]).toContain('stroke="#000000" stroke-width="0.015" stroke-opacity="0.28"')
  expect(svg).not.toContain('data-base-highlight')
  if (profile === 'LCK') expect(svg).toContain('data-lck-concavity')
})
