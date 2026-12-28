import type { KeyboardLayout } from '../../../core/model/layout'
import { createInitialImageExportSettings, DEFAULT_PNG_DPI } from '../../../core/rendering/imageExport'
import type { LegendFontPreset } from '../../../shared/legend-fonts/registry'
import { canvasToPngBlob, generatePngImage, releasePngImage } from './pngImageExport'

export { canvasToPngBlob }

export interface PngProbeResult {
  readonly blob: Blob
  readonly url: string
  readonly width: number
  readonly height: number
  readonly presetId: string
}

/** Showcase wrapper around the same browser pipeline used by the PNG product format. */
export async function runPngTechnicalProbe(layout: KeyboardLayout, preset: LegendFontPreset,
  timeoutMs = 5000): Promise<PngProbeResult> {
  const result = await generatePngImage(layout,
    { ...createInitialImageExportSettings(layout), padding: .5 }, preset, DEFAULT_PNG_DPI, { timeoutMs })
  return { blob: result.blob, url: result.previewUrl, width: result.bounds.width,
    height: result.bounds.height, presetId: preset.id }
}

export function releasePngProbe(result: Pick<PngProbeResult, 'url'>) {
  releasePngImage({ previewUrl: result.url })
}
