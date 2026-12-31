// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { TINY_PNG } from '../../../core/rendering/fixtures/tinyPng'
import { withPngPixelsPerMetre } from '../../../core/rendering/pngDensity'
import { createDefaultGroup, createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { LEGEND_FONT_PRESETS, legendFontRenderSpec, resolveLegendFontPreset } from '../../../shared/legend-fonts/registry'
import { measureCanvasLegendBounds, paintCanvasLegends } from './canvasLegendProbe'
import { generateCanvasLegendPng, ligatureFreeRuns } from './canvasLegendPng'
import { createInitialImageExportSettings } from '../../../core/rendering/imageExport'

// Neo Retro's definition, which stays while the Playground does not offer it (NEO_RETRO_ENABLED):
// resolveLegendFontPreset('neo-retro') gives Neutral then.
const neoRetro = LEGEND_FONT_PRESETS.find(font => font.id === 'neo-retro')!

function fixture(fontId: 'neutral' | 'pixel' | 'neo-retro' = 'neutral') {
  const layout = createDefaultLayout({ name: 'Canvas Legend' })
  const initial = createDefaultKey({ id: 'rotated', position: { x: -1, y: 2 }, primary: { width: 2, height: 1 } })
  const key = { ...initial, rotation: 90, legend: { ...initial.legend, defaultSize: 5,
    text: { ...initial.legend.text, 'top-left': 'A  日本語', 'front-center': 'Front\n二行' } } }
  layout.keys = [key]
  return computeLayoutVisual(layout, { legendFont: legendFontRenderSpec(fontId === 'neo-retro' ? neoRetro : resolveLegendFontPreset(fontId)) })
}

function context() {
  const calls: unknown[][] = []
  const value = {
    font: '', fontKerning: 'auto', direction: 'inherit', textAlign: 'start', textBaseline: 'alphabetic', fillStyle: '',
    measureText: vi.fn((text: string) => ({ width: text.length * 8, actualBoundingBoxLeft: 1,
      actualBoundingBoxRight: text.length * 8 - 1, actualBoundingBoxAscent: 7, actualBoundingBoxDescent: 3 })),
    save: vi.fn(), restore: vi.fn(), translate: vi.fn((...args: unknown[]) => calls.push(['translate', ...args])),
    rotate: vi.fn((...args: unknown[]) => calls.push(['rotate', ...args])),
    fillText: vi.fn((...args: unknown[]) => calls.push(['fillText', ...args])),
  }
  return { value: value as unknown as CanvasRenderingContext2D, calls }
}

function neoProduct(fontSet: Pick<FontFaceSet, 'load' | 'check'>, timeoutMs = 100) {
  const layout = createDefaultLayout({ name: 'Neo product', author: 'Alice' })
  const key = createDefaultKey({ id: 'neo', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
  key.legend.text.center = 'Neo 日本語'
  layout.keys = [key]
  const settings = { ...createInitialImageExportSettings(layout), showTitleInImage: true, showAuthorInImage: true }
  const preset = neoRetro
  const draw = { ...context().value, drawImage: vi.fn() }
  const createCanvas = () => ({ width: 0, height: 0, getContext: () => draw,
    toBlob: (callback: BlobCallback) => callback(new Blob([TINY_PNG], { type: 'image/png' })) }) as unknown as HTMLCanvasElement
  const createImage = () => ({ naturalWidth: 128, naturalHeight: 128, decode: async () => undefined,
    set src(_value: string) {} }) as HTMLImageElement
  const generateSvg = vi.fn(async () => ({ blob: new Blob(['svg']), svgText: '<svg/>', previewUrl: 'blob:base',
    bounds: { artwork: { minX: 0, minY: 0, maxX: 1, maxY: 1 }, viewBox: { minX: 0, minY: 0, maxX: 1, maxY: 1 },
      width: 128, height: 128 }, hasText: true, issues: [] }))
  const options = { timeoutMs, fontSet, createCanvas, createImage, generateSvg,
    createObjectUrl: () => 'blob:png', revokeObjectUrl: vi.fn() }
  return { layout, settings, preset, options, draw }
}

describe('Canvas Legend adapter', () => {
  it.each([54, 112.5, 225])('uses resolved lines, font, rotation and exactly one %s px/u conversion', pixelsPerU => {
    const visual = fixture('pixel')
    const mock = context()
    const bounds = measureCanvasLegendBounds(visual, pixelsPerU, mock.value)
    expect(bounds).toBeDefined()
    expect(Object.values(bounds!).every(Number.isFinite)).toBe(true)
    paintCanvasLegends(mock.value, visual, { minX: -2, minY: 1, maxX: 2, maxY: 4 }, pixelsPerU)
    const painted = mock.calls.filter(call => call[0] === 'fillText')
    expect(painted.map(call => call[1])).toEqual(['A  日本語', 'Front', '二行'])
    expect(mock.calls).toContainEqual(['translate', pixelsPerU, pixelsPerU])
    expect(mock.calls).toContainEqual(['rotate', Math.PI / 2])
    expect(mock.value.font).toContain(`${visual.keys[0].legends.at(-1)!.fontSize * pixelsPerU}px`)
    expect(mock.value.font).toContain('Legend BestTen CRT')
  })

  it('maps SVG middle anchor to Canvas center, preserves line-level shaping, and balances ink metrics around Pure centerY', () => {
    const visual = fixture('neo-retro')
    const mock = context()
    paintCanvasLegends(mock.value, visual, { minX: -2, minY: 1, maxX: 2, maxY: 4 }, 128)
    expect(mock.value.measureText).toHaveBeenCalledWith('A  日本語')
    expect(mock.value.measureText).toHaveBeenCalledWith('Front')
    expect(mock.calls.filter(call => call[0] === 'fillText')).toHaveLength(3)
    expect(mock.value.fontKerning).toBe('normal')
    expect(mock.value.direction).toBe('ltr')
    expect(mock.value.textBaseline).toBe('alphabetic')
  })

  it('paints group names in the font of the legends, below them and on the baseline of the SVG', () => {
    const layout = createDefaultLayout({ name: '' })
    const key = createDefaultKey({ id: 'k', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
    key.groupId = 'g'; key.legend.text.center = 'A'
    layout.keys = [key]; layout.groups = [createDefaultGroup('g', 'Fn')]; layout.editor.showGroups = true
    const { value, calls } = context()
    paintCanvasLegends(value, computeLayoutVisual(layout, { legendFont: legendFontRenderSpec(neoRetro) }), { minX: -1, minY: -1, maxX: 2, maxY: 2 }, 100)
    const texts = calls.filter(call => call[0] === 'fillText')
    expect(texts.map(call => call[1])).toEqual(['Fn', 'A'])
    expect(texts[0].slice(2)).toEqual([expect.closeTo(100, 9), expect.closeTo((1 - .32 + .05 + .8 * neoRetro.ascentEm * .26) * 100, 9)])
  })

  it('draws the letters fonts join one by one, side by side and around the same anchor', () => {
    expect(['Office', 'shuffle', 'fi', 'The otter', 'Shift', 'FF', 'Tab', '漢字'].map(text => ligatureFreeRuns(text).join('|')))
      .toEqual(['Of|f|ice', 'shuf|f|le', 'f|i', 'T|he ot|t|er', 'Shif|t', 'FF', 'Tab', '漢字'])
    const layout = createDefaultLayout({ name: '' })
    const key = createDefaultKey({ id: 'k', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
    key.groupId = 'g'; key.legend.text.center = 'Office'
    layout.keys = [key]; layout.groups = [createDefaultGroup('g', 'fl')]; layout.editor.showGroups = true
    const visual = computeLayoutVisual(layout, { legendFont: legendFontRenderSpec(neoRetro) })
    const { value, calls } = context()
    paintCanvasLegends(value, visual, { minX: 0, minY: 0, maxX: 1, maxY: 1 }, 100)
    const texts = calls.filter(call => call[0] === 'fillText'), middle = visual.keys[0].legends[0].x * 100, start = visual.groups[0].label!.x * 100
    // Every character is 8 px wide here: "fl" from its start, "Office" from 24 px left of the middle.
    expect(texts.map(call => [call[1], call[2]])).toEqual([['f', expect.closeTo(start, 9)], ['l', expect.closeTo(start + 8, 9)],
      ['Of', expect.closeTo(middle - 24, 9)], ['f', expect.closeTo(middle - 8, 9)], ['ice', expect.closeTo(middle, 9)]])
    expect(new Set(texts.slice(2).map(call => call[3])).size).toBe(1)
    // The ink of this context reaches from 1 px before a run to 1 px before its end.
    const ink = measureCanvasLegendBounds(visual, 100, value)!
    expect([ink.minX * 100, ink.maxX * 100]).toEqual([expect.closeTo(middle - 25, 9), expect.closeTo(middle + 23, 9)])
  })

  it('requires a confirmed loaded Neo face, does not cache failure, and produces a decoded product PNG on retry', async () => {
    const preset = neoRetro
    const face = { family: preset.cssFamily, weight: '600', style: 'normal', status: 'loaded' } as FontFace
    const fontSet = { load: vi.fn<FontFaceSet['load']>().mockRejectedValueOnce(new Error('missing asset'))
      .mockResolvedValueOnce([face]), check: vi.fn(() => true) }
    const { layout, settings, options } = neoProduct(fontSet)
    await expect(generateCanvasLegendPng(layout, settings, preset, 150, options)).rejects.toMatchObject({
      issues: [expect.objectContaining({ code: 'image.font_load_failed' })],
    })
    const result = await generateCanvasLegendPng(layout, settings, preset, 150, options)
    expect(result).toMatchObject({
      previewUrl: 'blob:png', loadedFace: 'Legend Kaisotai Next UP B 600 normal', mimeType: 'image/png',
    })
    expect(new Uint8Array(await result.blob.arrayBuffer())).toEqual(withPngPixelsPerMetre(TINY_PNG, 5906))
    expect(fontSet.load).toHaveBeenCalledTimes(2)
    expect(options.generateSvg).toHaveBeenCalledWith(layout, settings, expect.anything(), expect.objectContaining({
      omitLegendsInFinal: true, pngDpi: 150,
    }))
  })

  it.each([
    { caseName: 'quoted family serialization', family: '"Legend Kaisotai Next UP B"', weight: '600', check: true },
    { caseName: 'weight range serialization', family: 'Legend Kaisotai Next UP B', weight: '600 600', check: true },
    { caseName: 'a false check() despite a loaded face', family: 'Legend Kaisotai Next UP B', weight: '600', check: false },
  ])('accepts a loaded primary CSS face with $caseName', async ({ family, weight, check }) => {
    const face = { family, weight, style: 'normal', status: 'loaded' } as FontFace
    const fontSet = { load: vi.fn<FontFaceSet['load']>().mockResolvedValue([face]), check: vi.fn(() => check) }
    const { layout, settings, preset, options, draw } = neoProduct(fontSet)
    await expect(generateCanvasLegendPng(layout, settings, preset, 150, options)).resolves.toMatchObject({
      loadedFace: 'Legend Kaisotai Next UP B 600 normal', mimeType: 'image/png',
    })
    expect(fontSet.load).toHaveBeenCalledWith('normal 600 32px "Legend Kaisotai Next UP B"', expect.stringContaining('Neo 日本語'))
    expect(fontSet.check).not.toHaveBeenCalled()
    expect(draw.font).toContain('"Legend Kaisotai Next UP B", "Legend Noto Sans JP", sans-serif')
  })

  it('rejects an empty matched-face list or an unloaded returned face instead of silently using fallback', async () => {
    const preset = neoRetro
    for (const faces of [[], [{ family: preset.cssFamily, weight: '600', style: 'normal', status: 'unloaded' } as FontFace]]) {
      const fontSet = { load: vi.fn<FontFaceSet['load']>().mockResolvedValue(faces), check: vi.fn(() => true) }
      const { layout, settings, options } = neoProduct(fontSet)
      await expect(generateCanvasLegendPng(layout, settings, preset, 150, options)).rejects.toMatchObject({
        issues: [expect.objectContaining({ code: 'image.font_load_failed', path: 'font' })],
      })
    }
  })

  it('reports FontFaceSet.load rejection and timeout with distinct issues', async () => {
    const rejected = { load: vi.fn<FontFaceSet['load']>().mockRejectedValue(new Error('font unavailable')),
      check: vi.fn(() => true) }
    const failure = neoProduct(rejected)
    await expect(generateCanvasLegendPng(failure.layout, failure.settings, failure.preset, 150, failure.options))
      .rejects.toMatchObject({ issues: [expect.objectContaining({ code: 'image.font_load_failed', path: 'font' })] })
    const domRejected = { load: vi.fn<FontFaceSet['load']>().mockRejectedValue(new DOMException('font syntax', 'SyntaxError')),
      check: vi.fn(() => true) }
    const domFailure = neoProduct(domRejected)
    await expect(generateCanvasLegendPng(domFailure.layout, domFailure.settings, domFailure.preset, 150, domFailure.options))
      .rejects.toMatchObject({ issues: [expect.objectContaining({ code: 'image.font_load_failed', path: 'font' })] })
    const pending = { load: vi.fn<FontFaceSet['load']>().mockReturnValue(new Promise<FontFace[]>(() => {})),
      check: vi.fn(() => true) }
    const timeout = neoProduct(pending, 5)
    await expect(generateCanvasLegendPng(timeout.layout, timeout.settings, timeout.preset, 150, timeout.options))
      .rejects.toMatchObject({ issues: [expect.objectContaining({ code: 'image.font_load_timeout', path: 'font' })] })
  })
})
