// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { LEGEND_FONT_PRESETS, legendFontRenderSpec, resolveLegendFontPreset } from '../../../shared/legend-fonts/registry'
import { measureCanvasLegendBounds, paintCanvasLegends } from './canvasLegendProbe'
import { generateCanvasLegendPng } from './canvasLegendPng'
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
    toBlob: (callback: BlobCallback) => callback(new Blob(['png'], { type: 'image/png' })) }) as unknown as HTMLCanvasElement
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
  it.each([64, 128, 256] as const)('uses resolved lines, font, rotation and exactly one %s px/u conversion', resolution => {
    const visual = fixture('pixel')
    const mock = context()
    const bounds = measureCanvasLegendBounds(visual, resolution, mock.value)
    expect(bounds).toBeDefined()
    expect(Object.values(bounds!).every(Number.isFinite)).toBe(true)
    paintCanvasLegends(mock.value, visual, { minX: -2, minY: 1, maxX: 2, maxY: 4 }, resolution)
    const painted = mock.calls.filter(call => call[0] === 'fillText')
    expect(painted.map(call => call[1])).toEqual(['A  日本語', 'Front', '二行'])
    expect(mock.calls).toContainEqual(['translate', resolution, resolution])
    expect(mock.calls).toContainEqual(['rotate', Math.PI / 2])
    expect(mock.value.font).toContain(`${visual.keys[0].legends.at(-1)!.fontSize * resolution}px`)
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

  it('requires a confirmed loaded Neo face, does not cache failure, and produces a decoded product PNG on retry', async () => {
    const preset = neoRetro
    const face = { family: preset.cssFamily, weight: '600', style: 'normal', status: 'loaded' } as FontFace
    const fontSet = { load: vi.fn<FontFaceSet['load']>().mockRejectedValueOnce(new Error('missing asset'))
      .mockResolvedValueOnce([face]), check: vi.fn(() => true) }
    const { layout, settings, options } = neoProduct(fontSet)
    await expect(generateCanvasLegendPng(layout, settings, preset, 128, options)).rejects.toMatchObject({
      issues: [expect.objectContaining({ code: 'image.font_load_failed' })],
    })
    await expect(generateCanvasLegendPng(layout, settings, preset, 128, options)).resolves.toMatchObject({
      previewUrl: 'blob:png', loadedFace: 'Legend Kaisotai Next UP B 600 normal', mimeType: 'image/png',
    })
    expect(fontSet.load).toHaveBeenCalledTimes(2)
    expect(options.generateSvg).toHaveBeenCalledWith(layout, settings, expect.anything(), expect.objectContaining({
      omitLegendsInFinal: true, rasterResolution: 128,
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
    await expect(generateCanvasLegendPng(layout, settings, preset, 128, options)).resolves.toMatchObject({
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
      await expect(generateCanvasLegendPng(layout, settings, preset, 128, options)).rejects.toMatchObject({
        issues: [expect.objectContaining({ code: 'image.font_load_failed', path: 'font' })],
      })
    }
  })

  it('reports FontFaceSet.load rejection and timeout with distinct issues', async () => {
    const rejected = { load: vi.fn<FontFaceSet['load']>().mockRejectedValue(new Error('font unavailable')),
      check: vi.fn(() => true) }
    const failure = neoProduct(rejected)
    await expect(generateCanvasLegendPng(failure.layout, failure.settings, failure.preset, 128, failure.options))
      .rejects.toMatchObject({ issues: [expect.objectContaining({ code: 'image.font_load_failed', path: 'font' })] })
    const domRejected = { load: vi.fn<FontFaceSet['load']>().mockRejectedValue(new DOMException('font syntax', 'SyntaxError')),
      check: vi.fn(() => true) }
    const domFailure = neoProduct(domRejected)
    await expect(generateCanvasLegendPng(domFailure.layout, domFailure.settings, domFailure.preset, 128, domFailure.options))
      .rejects.toMatchObject({ issues: [expect.objectContaining({ code: 'image.font_load_failed', path: 'font' })] })
    const pending = { load: vi.fn<FontFaceSet['load']>().mockReturnValue(new Promise<FontFace[]>(() => {})),
      check: vi.fn(() => true) }
    const timeout = neoProduct(pending, 5)
    await expect(generateCanvasLegendPng(timeout.layout, timeout.settings, timeout.preset, 128, timeout.options))
      .rejects.toMatchObject({ issues: [expect.objectContaining({ code: 'image.font_load_timeout', path: 'font' })] })
  })
})
