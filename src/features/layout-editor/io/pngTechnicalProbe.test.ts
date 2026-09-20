// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { resolveLegendFontPreset } from '../../../shared/legend-fonts/registry'
import { createPngProbeFixture } from './imageExportShowcaseFixtures'
import { canvasToPngBlob, runPngTechnicalProbe } from './pngTechnicalProbe'

describe('PNG technical probe browser boundaries', () => {
  it('rejects a null toBlob result', async () => {
    const canvas = { toBlob: (callback: BlobCallback) => callback(null) } as HTMLCanvasElement
    await expect(canvasToPngBlob(canvas)).rejects.toMatchObject({
      issues: [expect.objectContaining({ code: 'image.png_blob_failed' })],
    })
  })

  it('returns the exact browser-created PNG Blob', async () => {
    const png = new Blob(['png'], { type: 'image/png' })
    const canvas = { toBlob: vi.fn((callback: BlobCallback) => callback(png)) } as unknown as HTMLCanvasElement
    await expect(canvasToPngBlob(canvas)).resolves.toBe(png)
  })

  it('routes Neo Retro to FontFaceSet without fetching or embedding its runtime binary', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    await expect(runPngTechnicalProbe(createPngProbeFixture(), resolveLegendFontPreset('neo-retro')))
      .rejects.toMatchObject({ issues: [expect.objectContaining({ code: 'image.font_load_failed' })] })
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })
})
