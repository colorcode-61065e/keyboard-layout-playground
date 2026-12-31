import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { computeLayoutVisual } from './layoutVisual'
import { createSettingsShowcaseLayout } from '../../features/layout-editor/settings/showcaseFixtures'
import { LayoutArtwork } from '../../features/layout-editor/rendering/LayoutArtwork'
import { legendFontRenderSpec, resolveLegendFontPreset } from '../../shared/legend-fonts/registry'

describe('resolved Legend font rendering', () => {
  const layout = createSettingsShowcaseLayout()
  const legacy = computeLayoutVisual(layout)
  it('leaves the bare renderer on Helvetica / Arial / sans-serif, 400 / normal', () => {
    for (const key of legacy.keys) for (const legend of key.legends) {
      expect(legend.fontFamily).toBe('Helvetica, Arial, sans-serif')
      expect(legend.fontWeight).toBe(400)
      expect(legend.fontStyle).toBe('normal')
    }
  })
  it.each(['neutral', 'modern', 'kawaii', 'gothic', 'starlight', 'pixel', 'neo-retro', 'electric'])('%s changes only Legend font, including themed Legends', id => {
    const font = legendFontRenderSpec(resolveLegendFontPreset(id))
    const visual = computeLayoutVisual(layout, { legendFont: font })
    expect(visual.groups).toEqual(legacy.groups)
    expect(visual.groups[0].label?.fontFamily).toBe('Helvetica, Arial, sans-serif')
    visual.keys.forEach((key, i) => {
      expect(key.body).toEqual(legacy.keys[i].body)
      key.legends.forEach((legend, j) => {
        const { verticalOffsetEm = 0, ascentEm, descentEm, ...attributes } = font
        const before = legacy.keys[i].legends[j]
        const shift = before.fontSize * verticalOffsetEm
        expect(legend).toEqual({ ...before, ...attributes, fontMetrics: { ascentEm, descentEm }, blockTop: before.blockTop + shift,
          lines: before.lines.map(line => ({ ...line, centerY: expect.closeTo(line.centerY + shift, 12) })) })
        if (layout.keys[i].groupId) expect(legend.color).toEqual(visual.groups[0].keyTheme.textColor)
      })
    })
    const markup = renderToStaticMarkup(<LayoutArtwork visual={visual} resourceNamespace="font-test" />)
    expect(markup).toContain('font-weight="' + font.fontWeight + '"')
    expect(markup).toContain('Legend Noto Sans JP')
    expect(markup).toContain('☆')
  })
})
