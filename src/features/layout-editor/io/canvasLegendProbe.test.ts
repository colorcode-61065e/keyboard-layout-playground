// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { legendFontRenderSpec, resolveLegendFontPreset } from '../../../shared/legend-fonts/registry'
import { measureCanvasLegendBounds, paintCanvasLegends } from './canvasLegendProbe'
import { generateCanvasLegendPng } from './canvasLegendPng'
import { createInitialImageExportSettings } from '../../../core/rendering/imageExport'

function fixture(fontId: 'neutral' | 'pixel' | 'neo-retro' = 'neutral') {
  const layout = createDefaultLayout({ name: 'Canvas Legend' })
  const initial = createDefaultKey({ id: 'rotated', position: { x: -1, y: 2 }, primary: { width: 2, height: 1 } })
  const key = { ...initial, rotation: 90, legend: { ...initial.legend, defaultSize: 5,
    text: { ...initial.legend.text, 'top-left': 'A  日本語', 'front-center': 'Front\n二行' } } }
  layout.keys = [key]
  return computeLayoutVisual(layout, { legendFont: legendFontRenderSpec(resolveLegendFontPreset(fontId)) })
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
    const layout = createDefaultLayout({ name: 'Neo product', author: 'Alice' })
    const key = createDefaultKey({ id: 'neo', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
    key.legend.text.center = 'Neo 日本語'
    layout.keys = [key]
    const settings = { ...createInitialImageExportSettings(layout), showTitleInImage: true, showAuthorInImage: true }
    const preset = resolveLegendFontPreset('neo-retro')
    const face = { family: preset.cssFamily, weight: '600', style: 'normal', status: 'loaded' } as FontFace
    const fontSet = { load: vi.fn<FontFaceSet['load']>().mockRejectedValueOnce(new Error('missing asset'))
      .mockResolvedValueOnce([face]), check: vi.fn(() => true) }
    const draw = { drawImage: vi.fn(), save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(),
      fillText: vi.fn(), measureText: vi.fn((text: string) => ({ width: text.length * 8, actualBoundingBoxLeft: 1,
        actualBoundingBoxRight: text.length * 8 - 1, actualBoundingBoxAscent: 7, actualBoundingBoxDescent: 3 })),
      font: '', fontKerning: 'auto', direction: 'inherit', textAlign: 'start', textBaseline: 'alphabetic', fillStyle: '' }
    const createCanvas = () => ({ width: 0, height: 0, getContext: () => draw,
      toBlob: (callback: BlobCallback) => callback(new Blob(['png'], { type: 'image/png' })) }) as unknown as HTMLCanvasElement
    const createImage = () => ({ naturalWidth: 128, naturalHeight: 128, decode: async () => undefined,
      set src(_value: string) {} }) as HTMLImageElement
    const generateSvg = vi.fn(async () => ({ blob: new Blob(['svg']), svgText: '<svg/>', previewUrl: 'blob:base',
      bounds: { artwork: { minX: 0, minY: 0, maxX: 1, maxY: 1 }, viewBox: { minX: 0, minY: 0, maxX: 1, maxY: 1 },
        width: 128, height: 128 }, hasText: true, issues: [] }))
    const options = { timeoutMs: 100, fontSet, createCanvas, createImage, generateSvg,
      createObjectUrl: () => 'blob:png', revokeObjectUrl: vi.fn() }
    await expect(generateCanvasLegendPng(layout, settings, preset, 128, options)).rejects.toMatchObject({
      issues: [expect.objectContaining({ code: 'image.font_load_failed' })],
    })
    await expect(generateCanvasLegendPng(layout, settings, preset, 128, options)).resolves.toMatchObject({
      previewUrl: 'blob:png', loadedFace: 'Legend Kaisotai Next UP B 600 normal', mimeType: 'image/png',
    })
    expect(fontSet.load).toHaveBeenCalledTimes(2)
    expect(generateSvg).toHaveBeenCalledWith(layout, settings, expect.anything(), expect.objectContaining({
      omitLegendsInFinal: true, rasterResolution: 128,
    }))
  })
})
