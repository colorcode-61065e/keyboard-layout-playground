import type { Bounds } from '../../../core/geometry/rect'
import type { KeyboardLayout } from '../../../core/model/layout'
import type { ImageExportSettings, PngResolution } from '../../../core/rendering/imageExport'
import type { LegendFontPreset } from '../../../shared/legend-fonts/registry'
import { generateCanvasLegendPng } from './canvasLegendPng'

export { measureCanvasLegendBounds, paintCanvasLegends } from './canvasLegendPng'

export interface CanvasLegendProbeResult {
  readonly blob: Blob
  readonly url: string
  readonly width: number
  readonly height: number
  readonly resolution: PngResolution
  readonly bounds: Bounds
  readonly loadedFace: string
}

/** Showcase wrapper around the same browser pipeline used by product Neo Retro PNG export. */
export async function runCanvasLegendProbe(layout: KeyboardLayout, settings: ImageExportSettings,
  preset: LegendFontPreset, resolution: PngResolution, signal?: AbortSignal): Promise<CanvasLegendProbeResult> {
  const result = await generateCanvasLegendPng(layout, settings, preset, resolution, { signal })
  return { blob: result.blob, url: result.previewUrl, width: result.bounds.width, height: result.bounds.height,
    resolution, bounds: result.bounds.viewBox, loadedFace: result.loadedFace }
}

export function releaseCanvasLegendProbe(result: Pick<CanvasLegendProbeResult, 'url'>) {
  URL.revokeObjectURL(result.url)
}
