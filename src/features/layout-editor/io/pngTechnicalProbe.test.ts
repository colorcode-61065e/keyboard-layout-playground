// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { LEGEND_FONT_PRESETS } from '../../../shared/legend-fonts/registry'
import { TINY_PNG } from '../../../core/rendering/fixtures/tinyPng'
import { withPngPixelsPerMetre } from '../../../core/rendering/pngDensity'
import { createPngProbeFixture } from './imageExportShowcaseFixtures'
import { canvasToPngBlob, runPngTechnicalProbe } from './pngTechnicalProbe'

// Neo Retro's definition, which stays while the Playground does not offer it (NEO_RETRO_ENABLED):
// resolveLegendFontPreset('neo-retro') gives Neutral then.
const neoRetro = LEGEND_FONT_PRESETS.find(font => font.id === 'neo-retro')!

describe('PNG technical probe browser boundaries', () => {
  it('rejects a null toBlob result', async () => {
    const canvas = { toBlob: (callback: BlobCallback) => callback(null) } as HTMLCanvasElement
    await expect(canvasToPngBlob(canvas, 150)).rejects.toMatchObject({
      issues: [expect.objectContaining({ code: 'image.png_blob_failed' })],
    })
  })

  it.each([[72, 2835], [150, 5906], [300, 11811]] as const)('returns the browser-created PNG, saying %s dpi and nothing else new', async (dpi, pixelsPerMetre) => {
    const png = new Blob([TINY_PNG], { type: 'image/png' })
    const canvas = { toBlob: vi.fn((callback: BlobCallback) => callback(png)) } as unknown as HTMLCanvasElement
    const result = await canvasToPngBlob(canvas, dpi)
    expect(result.type).toBe('image/png')
    expect(new Uint8Array(await result.arrayBuffer())).toEqual(withPngPixelsPerMetre(TINY_PNG, pixelsPerMetre))
  })

  it('routes Neo Retro to FontFaceSet without fetching or embedding its runtime binary', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    await expect(runPngTechnicalProbe(createPngProbeFixture(), neoRetro))
      .rejects.toMatchObject({ issues: [expect.objectContaining({ code: 'image.font_load_failed' })] })
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })
})
