// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import { createInitialImageExportSettings } from '../../../core/rendering/imageExport'
import type { PngResolution } from '../../../core/rendering/imageExport'
import { resolveLegendFontPreset } from '../../../shared/legend-fonts/registry'
import { canvasToPngBlob, generatePngImage, preflightPngImage } from './pngImageExport'
import { ImageExportFailure } from './svgImageExport'

function fixture(text = 'A') {
  const layout = createDefaultLayout({ name: 'PNG' })
  const key = createDefaultKey({ id: 'key', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
  key.legend.text.center = text
  layout.keys = [key]
  return layout
}

describe('PNG product browser boundary', () => {
  const fakeSvg = () => ({ blob: new Blob(['svg'], { type: 'image/svg+xml' }), svgText: '<svg/>', previewUrl: 'blob:svg',
    bounds: { artwork: { minX: 0, minY: 0, maxX: 1, maxY: 1 }, viewBox: { minX: 0, minY: 0, maxX: 1, maxY: 1 },
      width: 128, height: 128 }, hasText: false, issues: [] })
  const noLegend = (layout: ReturnType<typeof fixture>) => ({ ...createInitialImageExportSettings(layout), showLegends: false })
  const image = (decode: () => Promise<void>, width = 128, height = 128) => ({ decode, naturalWidth: width,
    naturalHeight: height, set src(_value: string) {} }) as HTMLImageElement
  const canvas = (context: CanvasRenderingContext2D | null, blob = new Blob(['png'], { type: 'image/png' })) => ({
    width: 0, height: 0, getContext: () => context, toBlob: (callback: BlobCallback) => callback(blob),
  }) as unknown as HTMLCanvasElement

  it('rejects a throwing encoder and a non-PNG Blob without substituting output', async () => {
    const throwing = { toBlob: () => { throw new DOMException('blocked', 'SecurityError') } } as unknown as HTMLCanvasElement
    await expect(canvasToPngBlob(throwing)).rejects.toMatchObject({
      issues: [expect.objectContaining({ code: 'image.png_blob_failed' })],
    })
    const wrong = { toBlob: (callback: BlobCallback) => callback(new Blob(['x'], { type: 'image/jpeg' })) } as unknown as HTMLCanvasElement
    await expect(canvasToPngBlob(wrong)).rejects.toMatchObject({
      issues: [expect.objectContaining({ code: 'image.png_blob_failed' })],
    })
  })

  it('rejects unsupported resolution and an oversized raster before fetch or DOM allocation', async () => {
    const layout = fixture()
    const settings = createInitialImageExportSettings(layout)
    expect(() => preflightPngImage(layout, settings, resolveLegendFontPreset('neutral'), 96 as PngResolution))
      .toThrow(expect.objectContaining({ issues: [expect.objectContaining({ code: 'image.invalid_resolution' })] }))
    layout.keys[0].shape.primary.width = 100
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const createSpy = vi.spyOn(document, 'createElement')
    await expect(generatePngImage(layout, settings, resolveLegendFontPreset('neutral'), 64))
      .rejects.toMatchObject({ issues: [expect.objectContaining({ code: 'image.png_size_limit', values: expect.objectContaining({
        maxLongEdge: 4096, maxPixels: 16_000_000,
      }) })] })
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(createSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
    createSpy.mockRestore()
  })

  it('rejects an invalid font response before measurement and distinguishes it from supported glyph fallback', async () => {
    const layout = fixture('日本語 ♡')
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, status: 200,
      arrayBuffer: async () => new TextEncoder().encode('not-woff2').buffer } as Response)
    const createSpy = vi.spyOn(document, 'createElement')
    await expect(generatePngImage(layout, createInitialImageExportSettings(layout),
      resolveLegendFontPreset('modern'), 128)).rejects.toMatchObject({
      issues: [expect.objectContaining({ code: 'image.font_response_invalid' })],
    })
    expect(createSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
    createSpy.mockRestore()
  })

  it('selects the validated Canvas Legend product path only when visible Neo Retro key legend text requires it', () => {
    const layout = fixture('A')
    const settings = createInitialImageExportSettings(layout)
    expect(preflightPngImage(layout, settings, resolveLegendFontPreset('neo-retro'), 128))
      .toMatchObject({ usesLegendFont: true, renderMethod: 'canvas-legend' })
    expect(preflightPngImage(layout, settings, resolveLegendFontPreset('neutral'), 128))
      .toMatchObject({ usesLegendFont: true, renderMethod: 'embedded-svg' })
    expect(preflightPngImage(layout, { ...settings, showLegends: false },
      resolveLegendFontPreset('neo-retro'), 128).usesLegendFont).toBe(false)
    layout.keys[0].legend.text.center = ''
    expect(preflightPngImage(layout, settings, resolveLegendFontPreset('neo-retro'), 128).usesLegendFont).toBe(false)
    layout.keys[0].legend.text.center = '\n'
    expect(preflightPngImage(layout, settings, resolveLegendFontPreset('neo-retro'), 128).usesLegendFont).toBe(false)
    layout.metadata.name = 'Neo metadata 日本語'
    const metadataOnly = { ...settings, showTitleInImage: true }
    expect(preflightPngImage(layout, metadataOnly, resolveLegendFontPreset('neo-retro'), 128))
      .toMatchObject({ usesLegendFont: false, renderMethod: 'none' })
  })

  it('routes visible Neo Retro legends through the shared Canvas product generator without fetching font binary', async () => {
    const layout = fixture('Neo 日本語')
    const settings = { ...createInitialImageExportSettings(layout), showTitleInImage: true, showAuthorInImage: true }
    layout.metadata.author = 'Alice\nBob'
    const result = { blob: new Blob(['png'], { type: 'image/png' }), previewUrl: 'blob:neo-product',
      bounds: { artwork: { minX: 0, minY: 0, maxX: 1, maxY: 1 }, viewBox: { minX: 0, minY: 0, maxX: 1, maxY: 1 },
        width: 128, height: 128 }, hasText: true, issues: [], resolution: 128 as const, mimeType: 'image/png' as const,
      loadedFace: 'Legend Kaisotai Next UP B 600 normal' }
    const generateCanvasLegend = vi.fn(async () => result)
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    await expect(generatePngImage(layout, settings, resolveLegendFontPreset('neo-retro'), 128,
      { generateCanvasLegend })).resolves.toBe(result)
    expect(generateCanvasLegend).toHaveBeenCalledWith(layout, settings, expect.objectContaining({ id: 'neo-retro' }),
      128, expect.objectContaining({ timeoutMs: 10000 }))
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('distinguishes font decode, resource SVG decode and missing Canvas context failures', async () => {
    const layout = fixture()
    const settings = noLegend(layout)
    const preset = resolveLegendFontPreset('neutral')
    const fontFailure = new ImageExportFailure([{ severity: 'error', code: 'image.font_decode_failed', path: 'font',
      message: 'Font decode failed.' }])
    await expect(generatePngImage(layout, settings, preset, 128, { generateSvg: async () => { throw fontFailure } }))
      .rejects.toBe(fontFailure)

    const revokeDecode = vi.fn()
    await expect(generatePngImage(layout, settings, preset, 128, { generateSvg: async () => fakeSvg(),
      createImage: () => image(async () => { throw Error('decode') }), revokeObjectUrl: revokeDecode }))
      .rejects.toMatchObject({ issues: [expect.objectContaining({ code: 'image.decode_failed' })] })
    expect(revokeDecode).toHaveBeenCalledWith('blob:svg')

    await expect(generatePngImage(layout, settings, preset, 128, { generateSvg: async () => fakeSvg(),
      createImage: () => image(async () => undefined), createCanvas: () => canvas(null), revokeObjectUrl: vi.fn() }))
      .rejects.toMatchObject({ issues: [expect.objectContaining({ code: 'image.canvas_unavailable' })] })
  })

  it('distinguishes final PNG decode and dimension mismatch and revokes both temporary URLs', async () => {
    const layout = fixture()
    const settings = noLegend(layout)
    const preset = resolveLegendFontPreset('neutral')
    const context = { drawImage: vi.fn() } as unknown as CanvasRenderingContext2D
    const revoked = vi.fn()
    let images = [image(async () => undefined), image(async () => { throw Error('png decode') })]
    await expect(generatePngImage(layout, settings, preset, 128, { generateSvg: async () => fakeSvg(),
      createImage: () => images.shift()!, createCanvas: () => canvas(context), createObjectUrl: () => 'blob:png',
      revokeObjectUrl: revoked })).rejects.toMatchObject({
      issues: [expect.objectContaining({ code: 'image.png_decode_failed' })],
    })
    expect(revoked).toHaveBeenCalledWith('blob:png')
    expect(revoked).toHaveBeenCalledWith('blob:svg')

    images = [image(async () => undefined), image(async () => undefined, 127, 128)]
    await expect(generatePngImage(layout, settings, preset, 128, { generateSvg: async () => fakeSvg(),
      createImage: () => images.shift()!, createCanvas: () => canvas(context), createObjectUrl: () => 'blob:png-2',
      revokeObjectUrl: vi.fn() })).rejects.toMatchObject({
      issues: [expect.objectContaining({ code: 'image.png_dimension_mismatch' })],
    })
  })
})
