/// <reference types="node" />
import { createHash } from 'node:crypto'
import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { LayoutArtwork } from './LayoutArtwork'
import { createLightingComparisonCases, createShowcaseCases, SHOWCASE_BASELINE_RENDER_TOKENS } from './showcaseFixtures'

const hash = (value: string) => createHash('sha256').update(value).digest('hex')
// Captured when the user promoted the 1,717-test Revised to Baseline, before Legend padding / specular changes.
it('preserves the complete 1,717-test Baseline markup for existing non-row showcase fixtures', () => {
  const markup = [...createLightingComparisonCases(), ...createShowcaseCases().filter(item => !item.title.endsWith(' / Profile Row'))]
    .map(item => renderToStaticMarkup(<svg><LayoutArtwork visual={computeLayoutVisual(item.layout,
      { tokens: SHOWCASE_BASELINE_RENDER_TOKENS })} resourceNamespace="frozen-baseline" /></svg>).slice(5, -6)).join('')
  expect(hash(markup)).toMatchInlineSnapshot(`"8ba6f6dbf5e0e04d8ee39a0bb696c9ac08fb53e8c68c73a0ef0a490dfd0dd76b"`)
})
it('preserves the previous Revised DCS / OEM / DSA / SA as the new Baseline', () => {
  const markup = createLightingComparisonCases().filter(item => ['DCS', 'OEM', 'DSA', 'SA'].includes(item.profile))
    .map(item => renderToStaticMarkup(<svg><LayoutArtwork visual={computeLayoutVisual(item.layout,
      { tokens: SHOWCASE_BASELINE_RENDER_TOKENS })} resourceNamespace="unchanged-revised" /></svg>).slice(5, -6)).join('')
  expect(hash(markup)).toMatchInlineSnapshot(`"93a30be12fcf1d9bdb47877b48bf8c27c714716ec3641c66c0084f2da26e1886"`)
})
