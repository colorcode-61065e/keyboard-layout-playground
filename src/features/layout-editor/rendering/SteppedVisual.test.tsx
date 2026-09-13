import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { computeKeyVisual } from '../../../core/rendering/keyVisual'
import { LayoutArtwork } from './LayoutArtwork'
import { RenderingShowcase } from './RenderingShowcase'
import { createSteppedComparisonCases, createSteppedShadowBlendDetailCase, createSteppedVariationCases, SHOWCASE_BASELINE_RENDER_TOKENS } from './showcaseFixtures'

const comparisons = createSteppedComparisonCases()
const renderStepped = (index: number) => renderToStaticMarkup(<LayoutArtwork
  visual={computeLayoutVisual({ ...comparisons[index].layout, keys: [comparisons[index].layout.keys[1]] })}
  resourceNamespace={'stepped-only-' + index} />)

it.each(comparisons)('$title keeps continuous unmarked and paints only the stepped lower, wall and upper layers', item => {
  const svg = renderToStaticMarkup(<LayoutArtwork visual={computeLayoutVisual(item.layout)} resourceNamespace={item.title} />)
  expect(svg.match(/data-stepped-lower/g)).toHaveLength(1)
  expect(svg.match(/data-stepped-wall/g)).toHaveLength(1)
  expect(svg.match(/data-stepped-upper/g)).toHaveLength(1)
  expect(svg).not.toContain('data-stepped-primary-outline')
  expect(svg.indexOf('data-base-outline')).toBeLessThan(svg.indexOf('data-stepped-lower'))
  expect(svg.indexOf('data-stepped-lower')).toBeLessThan(svg.indexOf('data-stepped-wall'))
  expect(svg.indexOf('data-stepped-wall')).toBeLessThan(svg.indexOf('data-stepped-upper'))
  expect(svg.indexOf('data-stepped-upper')).toBeLessThan(svg.indexOf('data-layer="legends"'))
  const lowerFill = svg.match(/data-stepped-lower=""[^>]* fill="([^"]+)"/)?.[1]
  const wallFill = svg.match(/data-stepped-wall=""[^>]* fill="([^"]+)"/)?.[1]
  expect(lowerFill).toBeTruthy()
  expect(wallFill).toBe(lowerFill)
  expect(svg).not.toMatch(/filter|blur|drop-shadow|box-shadow/)
})

it('retains DOYS / LAK raised and LCK concavity ordering inside Primary upper', () => {
  const doys = renderStepped(3), lck = renderStepped(4), lak = renderStepped(5)
  for (const svg of [doys, lak]) {
    expect(svg.indexOf('data-stepped-upper')).toBeLessThan(svg.indexOf('data-raised-wall'))
    expect(svg.indexOf('data-raised-wall')).toBeLessThan(svg.indexOf('data-raised-highlight'))
    expect(svg.indexOf('data-raised-highlight')).toBeLessThan(svg.indexOf('data-layer="legends"'))
    expect(svg).not.toContain('data-stepped-primary-outline')
  }
  expect(lck.indexOf('data-lck-concavity')).toBeLessThan(lck.indexOf('data-layer="legends"'))
  expect(lck).not.toContain('data-stepped-primary-outline')
})

it('paints JEWEL stepped layers behind existing rim, stone and Legend', () => {
  const item = createSteppedVariationCases()[1]
  const visual = computeLayoutVisual(item.layout)
  const jewel = visual.keys.find(key => key.body.kind === 'jewel')!
  const svg = renderToStaticMarkup(<LayoutArtwork visual={{ ...visual, keys: [jewel] }} resourceNamespace="jewel-step" />)
  expect(svg.indexOf('data-stepped-upper')).toBeLessThan(svg.indexOf('<ellipse'))
  expect(svg.indexOf('data-jewel-specular')).toBeLessThan(svg.indexOf('data-layer="legends"'))
  expect(svg).not.toContain('data-stepped-primary-outline')
  expect(svg.match(/data-stepped-(?:lower|wall|upper)/g)).toHaveLength(3)
})

it('keeps non-stepped compound SVG free of Primary perimeter separation', () => {
  const continuous = comparisons[0].layout.keys[0]
  const svg = renderToStaticMarkup(<LayoutArtwork
    visual={computeLayoutVisual({ ...comparisons[0].layout, keys: [continuous] })}
    resourceNamespace="continuous-compound" />)
  expect(svg.match(/data-base-outline/g)).toHaveLength(1)
  expect(svg).not.toContain('data-stepped-primary-outline')
})

it('keeps stepped rendering equal to the Phase 8A Final Baseline', () => {
  const value = structuredClone(comparisons[0].layout.keys[1])
  const stepped = computeKeyVisual(value, SHOWCASE_BASELINE_RENDER_TOKENS)
  expect(stepped).toEqual(computeKeyVisual(value))
  expect(stepped.body).toHaveProperty('stepped')
})

it('showcase covers required Profiles, same-geometry pairs and generic variations', () => {
  expect(comparisons.map(item => item.layout.keys[0].keycapStyle.profile))
    .toEqual(['DSA', 'DCS', 'FLAT', 'DOYS', 'LCK', 'LAK'])
  for (const item of comparisons) {
    const [continuous, stepped] = item.layout.keys
    expect(continuous.shape.primary).toEqual(stepped.shape.primary)
    expect(continuous.shape.secondary).toEqual(stepped.shape.secondary)
    expect(continuous.keycapStyle).toEqual(stepped.keycapStyle)
    expect(continuous.shape.stepped).toBe(false)
    expect(stepped.shape.stepped).toBe(true)
  }
  const variations = createSteppedVariationCases()
  expect(variations[0].layout.keys.map(key => key.legend.text.center))
    .toEqual(['contains', 'left', 'right', 'down', 'hidden'])
  expect(variations[1].layout.keys.map(key => key.keycapStyle.profile)).toEqual(['DCS', 'DSA', 'JEWEL'])
  expect(variations[1].layout.keys[0].rotation).toBe(15)
  expect(variations[1].layout.keys[1].shape.secondary).toBeUndefined()
  const detail = createSteppedShadowBlendDetailCase()
  expect(detail.layout.keys.map(key => key.keycapStyle.profile)).toEqual(['DCS', 'DCS', 'DCS'])
  expect(detail.layout.keys.map(key => key.shape.secondary)).toEqual([
    detail.layout.keys[0].shape.secondary,
    detail.layout.keys[0].shape.secondary,
    detail.layout.keys[0].shape.secondary,
  ])
})

it('renders the Stepped Visual section while retaining existing Showcase sections', () => {
  const svg = renderToStaticMarkup(<RenderingShowcase />)
  expect(svg).toContain('id="stepped-visual-title"')
  expect(svg).toContain('Stepped geometry variations')
  expect(svg).toContain('id="stepped-shadow-blend-detail"')
  expect(svg).toContain('Stepped shadow blend detail: light / mid / dark')
  expect(svg).toContain('Rotated 15° / no Secondary fallback / JEWEL stepped')
  for (const id of ['lighting-comparison-title', 'profile-row-comparison-title', 'corner-legend-comparison-title',
    'focused-comparison-title', 'jewel-detail-title', 'top-highlight-comparison-title', 'brass-comparison-title',
    'raised-detail-title']) expect(svg).toContain('id="' + id + '"')
})
