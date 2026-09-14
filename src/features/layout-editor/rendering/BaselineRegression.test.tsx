/// <reference types="node" />
import { createHash } from 'node:crypto'
import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { DEFAULT_RENDER_TOKENS } from '../../../core/rendering/tokens'
import { LayoutArtwork } from './LayoutArtwork'
import { createGroupShowcaseCases, createLightingComparisonCases, createProfileRowComparisonCases,
  createShowcaseCases, PHASE_8A_FINAL_BASELINE_RENDER_TOKENS } from './showcaseFixtures'

const hash = (value: string) => createHash('sha256').update(value).digest('hex')
const render = (items: ReturnType<typeof createShowcaseCases>, namespace: string) => items.map(item =>
  renderToStaticMarkup(<svg><LayoutArtwork visual={computeLayoutVisual(item.layout,
    { tokens: PHASE_8A_FINAL_BASELINE_RENDER_TOKENS })} resourceNamespace={namespace} /></svg>).slice(5, -6)).join('')

it('preserves the Phase 8A Final Baseline representative Artwork SVG structure', () => {
  const items = [...createLightingComparisonCases(), ...createProfileRowComparisonCases(), ...createShowcaseCases()]
  expect(hash(render(items, 'phase-8a-final-artwork')))
    .toMatchInlineSnapshot(`"98c52f4e93e1d593243a50250ea05edd56bc87ea3b85a88e93f7d7110fde499b"`)
})
it('preserves the Phase 8A Final Baseline Group-themed SVG structure', () => {
  expect(hash(render(Object.values(createGroupShowcaseCases()), 'phase-8a-final-groups')))
    .toMatchInlineSnapshot(`"baba8a328ee0c7fb5d0d2bd1118eaa2315cbb7d6929138e3ac5aa2cb8f8a0503"`)
})
it('keeps the Final Baseline token graph independent from production defaults', () => {
  expect(PHASE_8A_FINAL_BASELINE_RENDER_TOKENS).toEqual(DEFAULT_RENDER_TOKENS)
  expect(PHASE_8A_FINAL_BASELINE_RENDER_TOKENS).not.toBe(DEFAULT_RENDER_TOKENS)
  expect(PHASE_8A_FINAL_BASELINE_RENDER_TOKENS.profiles.DCS).not.toBe(DEFAULT_RENDER_TOKENS.profiles.DCS)
  expect(PHASE_8A_FINAL_BASELINE_RENDER_TOKENS.group).not.toBe(DEFAULT_RENDER_TOKENS.group)
  expect(PHASE_8A_FINAL_BASELINE_RENDER_TOKENS.jewel).not.toBe(DEFAULT_RENDER_TOKENS.jewel)
})
