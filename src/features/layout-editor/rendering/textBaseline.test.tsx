import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { LEGEND_POSITIONS } from '../../../core/model/layout'
import type { KeyboardLayout } from '../../../core/model/layout'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { LEGEND_FONT_PRESETS, legendFontExternalRenderSpec, legendFontRenderSpec } from '../../../shared/legend-fonts/registry'
import { LayoutArtwork } from './LayoutArtwork'
import { imageTextPixels } from './textPixels'

/** (ascent - descent) / 2 of each font, of the font size. */
const CENTRAL: Record<string, number> = { neutral: .436, modern: .3775, kawaii: .32, gothic: 755 / 2048, starlight: .38, pixel: .48,
  'neo-retro': .34, electric: 600 / 2048 }

function fixture(): KeyboardLayout {
  const layout = createDefaultLayout({ name: 'Baselines' })
  const every = createDefaultKey({ id: 'every', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
  LEGEND_POSITIONS.forEach(position => { every.legend.text[position] = 'A♡' })
  const lines = createDefaultKey({ id: 'lines', position: { x: 1, y: 0 }, primary: { width: 1, height: 1 } })
  lines.legend.text.center = 'Ag\nあ\n♡'
  const rotated = { ...createDefaultKey({ id: 'rotated', position: { x: 3, y: 0 }, primary: { width: 1, height: 1 } }), rotation: 30 }
  rotated.legend.text.center = 'R'
  const sized = createDefaultKey({ id: 'sized', position: { x: 5, y: 0 }, primary: { width: 1, height: 1 } })
  sized.legend.text = { 'top-left': 'S', center: 'M', 'bottom-right': 'L' }
  sized.legend.sizes = { 'top-left': 1, 'bottom-right': 9 }
  layout.keys = [every, lines, rotated, sized]
  layout.groups = [{ id: 'g', name: '右手 ♡', color: '#C9B5DD' }] as KeyboardLayout['groups']
  rotated.groupId = 'g'
  return layout
}
interface DrawnText { position?: string; fontSize: number; lines: { y: number; dy: number }[] }
function drawnTexts(svg: string): DrawnText[] {
  return [...svg.matchAll(/<text([^>]*)>(.*?)<\/text>/gs)].map(([, attributes, content]) => ({
    position: attributes.match(/data-legend-position="([^"]+)"/)?.[1], fontSize: Number(attributes.match(/font-size="([^"]+)"/)![1]),
    lines: [...content.matchAll(/<tspan x="[^"]+" y="([^"]+)" dy="([^"]+)"/g)].map(([, y, dy]) => ({ y: Number(y), dy: Number(dy) })) }))
}

describe('legends and group names are placed by their own numbers, not by the browser', () => {
  it.each(LEGEND_FONT_PRESETS.map(preset => [preset.id, preset] as const))('%s: every line is its middle and the shift of the font', (id, preset) => {
    for (const legendFont of [legendFontRenderSpec(preset), legendFontExternalRenderSpec(preset)]) {
      const visual = computeLayoutVisual(fixture(), { legendFont })
      const svg = renderToStaticMarkup(<LayoutArtwork visual={visual} resourceNamespace="baselines" />)
      expect(svg).not.toContain('dominant-baseline')
      expect(svg).not.toContain('alignment-baseline')
      const drawn = drawnTexts(svg).filter(text => text.position), expected = visual.keys.flatMap(key => key.legends)
      expect(drawn.map(text => text.position)).toEqual(expected.map(legend => legend.position))
      expect(drawn).toHaveLength(LEGEND_POSITIONS.length + 1 + 1 + 3)
      drawn.forEach((text, i) => {
        expect(text.lines.map(line => line.y)).toEqual(expected[i].lines.map(line => line.centerY))
        // The same for each line, whatever its characters: those Neutral stands in for stay on the line.
        for (const line of text.lines) expect(line.dy).toBeCloseTo(CENTRAL[id] * text.fontSize, 12)
      })
    }
  })
  it('keeps the rows of a key, its lines and its sizes in their places', () => {
    const visual = computeLayoutVisual(fixture()), [every, lines, rotated, sized] = visual.keys
    const y = (position: string) => every.legends.find(legend => legend.position === position)!.lines[0].centerY
    for (const row of ['top', 'bottom', 'front'] as const) expect(new Set([y(row + '-left'), y(row + '-center'), y(row + '-right')]).size).toBe(1)
    expect(new Set([y('center-left'), y('center'), y('center-right')]).size).toBe(1)
    expect(y('top-center')).toBeLessThan(y('center'))
    expect(y('center')).toBeLessThan(y('bottom-center'))
    expect(y('bottom-center')).toBeLessThan(y('front-center'))
    expect((y('top-center') + y('bottom-center')) / 2).toBeCloseTo(y('center'), 12)
    const [first, middle, last] = lines.legends[0].lines.map(line => line.centerY)
    expect(middle).toBeCloseTo(y('center'), 12)
    expect(middle - first).toBeCloseTo(last - middle, 12)
    // Placed before the key is turned.
    expect(rotated.legends[0].lines[0].centerY).toBeCloseTo(y('center'), 12)
    // Size 1, the default 5 and size 9: the smallest and the largest are centred on the same rule.
    expect(sized.legends.map(legend => legend.fontSize * 27)).toEqual([4, 8, 12].map(size => expect.closeTo(size, 9)))
  })
  it('hangs the group name from the inset of its frame, by the numbers of its preset', () => {
    for (const preset of LEGEND_FONT_PRESETS) {
      const visual = computeLayoutVisual(fixture(), { legendFont: legendFontRenderSpec(preset) }), group = visual.groups[0]
      const svg = renderToStaticMarkup(<LayoutArtwork visual={visual} resourceNamespace="name" />)
      const y = Number(svg.match(/<text[^>]* y="([^"]+)"[^>]*>右手 ♡<\/text>/)![1])
      const { y: top, fontSize } = group.label!
      expect(fontSize, preset.id).toBe(.26)
      // Pixel sits higher, as its legends do.
      expect(top).toBeCloseTo(group.bounds.y + .05 + preset.verticalOffsetEm * .26, 12)
      expect(y).toBeCloseTo(top + .8 * preset.ascentEm * .26, 12)
    }
  })
  it('puts them on the pixels of the image, where the scale is given', () => {
    const visual = computeLayoutVisual(fixture(), { legendFont: legendFontRenderSpec(LEGEND_FONT_PRESETS[0]) })
    const svg = renderToStaticMarkup(<LayoutArtwork visual={visual} resourceNamespace="pixels" textPixels={{ pixelsPerU: 112.5, gecko: false }} />)
    for (const text of drawnTexts(svg)) for (const { dy } of text.lines) expect(dy * 112.5).toBeCloseTo(Math.round(dy * 112.5), 9)
  })
})

describe('the browser that draws', () => {
  afterEach(() => vi.unstubAllGlobals())
  it.each([
    ['Firefox', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0', true],
    ['Firefox on iOS, which is WebKit', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/140.0 Mobile/15E148 Safari/605.1.15', false],
    ['Safari', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', false],
    ['Chrome', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36', false],
  ])('%s', (_, userAgent, gecko) => {
    vi.stubGlobal('navigator', { userAgent })
    expect(imageTextPixels(64)).toEqual({ pixelsPerU: 64, gecko })
  })
})
