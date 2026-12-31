import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { computeKeyVisual } from '../../../core/rendering/keyVisual'
import { DEFAULT_RENDER_TOKENS } from '../../../core/rendering/tokens'
import { JewelKeyVisual } from './JewelKeyVisual'
import { LegendVisual } from './LegendVisual'
import { RenderingShowcase } from './RenderingShowcase'
import { createCornerLegendComparisonCases, createJewelStoneComparisonCase,
  SHOWCASE_BASELINE_RENDER_TOKENS } from './showcaseFixtures'

it('fixes the Phase 8A Final Baseline independently from current production tokens', () => {
  expect(SHOWCASE_BASELINE_RENDER_TOKENS.legend.padding).toBe(.05)
  expect(SHOWCASE_BASELINE_RENDER_TOKENS.legend.frontHorizontalPadding).toBe(.04)
  expect(SHOWCASE_BASELINE_RENDER_TOKENS.jewel.specular).toEqual({ strength: .48, majorSize: .135,
    aspectRatio: .42, radialOffset: .72, orientation: 'tangent', fade: { midOffset: .50, midOpacity: .35 } })
  expect(SHOWCASE_BASELINE_RENDER_TOKENS.jewel.outerOutline).toBe(true)
  expect(SHOWCASE_BASELINE_RENDER_TOKENS.stepped).toEqual(DEFAULT_RENDER_TOKENS.stepped)
  expect(SHOWCASE_BASELINE_RENDER_TOKENS.group).toEqual({
    paddingX: .10, paddingTop: .32, paddingBottom: .10, cornerRadius: .08,
    strokeWidth: .015, strokeOpacity: .65, labelInsetX: .10, labelInsetY: .05,
    labelFontSize: .26, labelMinFontSize: .18,
  })
  expect(SHOWCASE_BASELINE_RENDER_TOKENS.group).not.toBe(DEFAULT_RENDER_TOKENS.group)
  expect(SHOWCASE_BASELINE_RENDER_TOKENS.jewel.gloss).toEqual(DEFAULT_RENDER_TOKENS.jewel.gloss)
  expect(SHOWCASE_BASELINE_RENDER_TOKENS.jewel.goldRim).toEqual(DEFAULT_RENDER_TOKENS.jewel.goldRim)
  expect(SHOWCASE_BASELINE_RENDER_TOKENS.topHighlights).toEqual(DEFAULT_RENDER_TOKENS.topHighlights)
})

it.each(createCornerLegendComparisonCases())('$title has four normal-size 1u corner examples for Final Baseline/current review', item => {
  expect(item.layout.keys).toHaveLength(4)
  expect(item.layout.keys.map(key => key.shape.primary)).toEqual(Array.from({ length: 4 }, () => ({ width: 1, height: 1 })))
  expect(item.layout.keys.map(key => Object.keys(key.legend.text))).toEqual([
    ['top-left'], ['top-right'], ['bottom-left'], ['bottom-right'],
  ])
  for (const value of item.layout.keys) {
    const baseline = computeKeyVisual(value, SHOWCASE_BASELINE_RENDER_TOKENS).legends[0]
    const revised = computeKeyVisual(value).legends[0]
    const baselineSvg = renderToStaticMarkup(<LegendVisual visual={baseline} />)
    const revisedSvg = renderToStaticMarkup(<LegendVisual visual={revised} />)
    expect(revisedSvg).toBe(baselineSvg)
    expect(revised).toEqual(baseline)
    expect(revisedSvg).toContain('x="' + revised.x + '"')
    expect(revisedSvg).toContain('y="' + revised.lines[0].centerY + '"')
  }
})

it('renders the enlarged Pure specular ellipse with unchanged orientation and gloss', () => {
  const value = createJewelStoneComparisonCase().layout.keys[1]
  const baseline = computeKeyVisual(value, SHOWCASE_BASELINE_RENDER_TOKENS).body
  const revised = computeKeyVisual(value).body
  if (baseline.kind !== 'jewel' || revised.kind !== 'jewel') throw new Error()
  const svg = renderToStaticMarkup(<JewelKeyVisual visual={revised} stoneId="stone" glossId="gloss"
    specularId="specular" rimId="rim" />)
  const ellipse = svg.match(/<ellipse data-jewel-specular=""[^>]+/)![0]
  expect(ellipse).toContain('rx="' + revised.stone.specular!.radiusX + '"')
  expect(ellipse).toContain('ry="' + revised.stone.specular!.radiusY + '"')
  expect(ellipse).toContain('transform="rotate(' + revised.stone.specular!.orientation)
  expect(revised.stone.specular!.orientation).toBe(baseline.stone.specular!.orientation)
  expect(revised.stone.gloss).toEqual(baseline.stone.gloss)
  expect(DEFAULT_RENDER_TOKENS.jewel.specular.strength).toBe(SHOWCASE_BASELINE_RENDER_TOKENS.jewel.specular.strength)
})

it('renders the normal-size corner section and keeps all existing Legend review sections', () => {
  const svg = renderToStaticMarkup(<RenderingShowcase />)
  expect(svg).toContain('id="corner-legend-comparison-title"')
  expect(svg).toContain('Corner Legend at Normal Key Size')
  expect(svg).toContain('DCS 1u / corner Legend')
  expect(svg).toContain('LAK 1u / corner Legend')
  expect(svg).toContain('FLAT 1u / corner Legend')
  expect(svg).toContain('Legend positions 0–11')
  expect(svg).toContain('Multiline / explicit newlines / preserved spaces')
  expect(svg).toContain('Legend sizes 1 / 3 / 5 / 9 + position overrides')
  expect(svg).toContain('Front Legend vertical clamp')
})
