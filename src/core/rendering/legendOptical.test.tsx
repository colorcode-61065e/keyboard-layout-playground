import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createDefaultKey, createDefaultLayout } from '../model/defaults'
import { LEGEND_POSITIONS } from '../model/layout'
import { rotatePoint } from '../geometry/point'
import { computeLayoutVisual } from './layoutVisual'
import { legendSizeToU } from './legendLayout'
import { LayoutArtwork } from '../../features/layout-editor/rendering/LayoutArtwork'
import { LEGEND_FONT_PRESETS, legendFontRenderSpec, resolveLegendFontPreset } from '../../shared/legend-fonts/registry'

const font = legendFontRenderSpec(resolveLegendFontPreset('pixel'))
function fixture(size = 5, profile: 'DCS' | 'JEWEL' = 'DCS') {
  const layout = createDefaultLayout({ name: 'Optical correction' })
  const key = createDefaultKey({ id: 'k', position: { x: -2, y: 3 }, primary: { width: 2, height: 2 }, profile,
    secondary: { offsetX: -.25, offsetY: 0, width: 2.25, height: 1 }, stepped: true })
  key.legend.defaultSize = size
  LEGEND_POSITIONS.forEach(position => { key.legend.text[position] = 'Num\nLock' })
  layout.keys = [key]
  return layout
}
describe('visual-only optical correction', () => {
  it('uses an offset only for Pixel, with unchanged legacy coordinates for zero', () => {
    LEGEND_FONT_PRESETS.forEach(preset => expect(legendFontRenderSpec(preset).verticalOffsetEm).toBe(preset.id === 'pixel' ? -.1 : 0))
    const layout = fixture()
    const legacy = computeLayoutVisual(layout)
    expect(computeLayoutVisual(layout, { legendFont: { fontFamily: 'Helvetica, Arial, sans-serif',
      fontWeight: 400, fontStyle: 'normal', verticalOffsetEm: 0, ascentEm: 1854 / 2048, descentEm: 434 / 2048 } })).toEqual(legacy)
  })
  it.each([3, 5])('shifts all 12 slots by effective font size at size %s; keeps multiline spacing', size => {
    for (const profile of ['DCS', 'JEWEL'] as const) {
      const layout = fixture(size, profile)
      const beforeModel = structuredClone(layout)
      const before = computeLayoutVisual(layout, { legendFont: { ...font, verticalOffsetEm: 0 } }).keys[0]
      const after = computeLayoutVisual(layout, { legendFont: font }).keys[0]
      expect(after.body).toEqual(before.body)
      after.legends.forEach((legend, i) => {
        const original = before.legends[i]
        const shift = original.fontSize * -.1
        expect(legend.blockTop - original.blockTop).toBeCloseTo(shift, 12)
        expect(legend.x).toBe(original.x)
        expect(legend.blockHeight).toBe(original.blockHeight)
        expect(legend.fontSize).toBe(original.fontSize)
        legend.lines.forEach((line, j) => expect(line.centerY - original.lines[j].centerY).toBeCloseTo(shift, 12))
        expect(legend.lines[1].centerY - legend.lines[0].centerY).toBeCloseTo(legend.fontSize, 12)
        if (!legend.position.startsWith('front')) expect(shift).toBeCloseTo(legendSizeToU(size) * -.1, 12)
      })
      expect(layout).toEqual(beforeModel)
    }
  })
  it('applies the shift before rotation rather than translating in World Y', () => {
    const layout = fixture()
    layout.keys[0] = { ...layout.keys[0], rotation: 90 }
    const before = computeLayoutVisual(layout, { legendFont: { ...font, verticalOffsetEm: 0 } })
    const after = computeLayoutVisual(layout, { legendFont: font })
    expect(after.keys[0].position).toEqual(before.keys[0].position)
    expect(after.keys[0].rotation).toBe(90)
    const a = before.keys[0].legends[4], b = after.keys[0].legends[4]
    const worldA = rotatePoint({ x: a.x, y: a.lines[0].centerY }, 90)
    const worldB = rotatePoint({ x: b.x, y: b.lines[0].centerY }, 90)
    expect(worldB.x - worldA.x).toBeCloseTo(a.fontSize * .1)
    expect(worldB.y).toBeCloseTo(worldA.y)
    const markup = renderToStaticMarkup(<LayoutArtwork visual={after} resourceNamespace="optical" />)
    expect(markup).toContain('translate(-2 3) rotate(90)')
  })
})
