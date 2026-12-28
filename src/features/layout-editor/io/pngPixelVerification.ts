import type { KeyboardLayout } from '../../../core/model/layout'
import { createInitialImageExportSettings, DEFAULT_PNG_DPI } from '../../../core/rendering/imageExport'
import type { ImageExportSettings, PngDpi } from '../../../core/rendering/imageExport'
import type { LegendFontPreset } from '../../../shared/legend-fonts/registry'
import { generatePngImage, releasePngImage } from './pngImageExport'

export interface PngPixelVerificationResult {
  readonly document: readonly [number, number, number, number]
  readonly transparent: readonly [number, number, number, number]
  readonly width: number
  readonly height: number
}

async function sample(blob: Blob, x: number, y: number): Promise<readonly [number, number, number, number]> {
  const url = URL.createObjectURL(blob)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('Pixel verification Canvas is unavailable.')
    context.drawImage(image, 0, 0)
    const data = context.getImageData(x, y, 1, 1).data
    return [data[0], data[1], data[2], data[3]]
  } finally { URL.revokeObjectURL(url) }
}

export async function verifyPngBackgroundPixels(layout: KeyboardLayout,
  preset: LegendFontPreset, overrides: Partial<ImageExportSettings> = {}, dpi: PngDpi = DEFAULT_PNG_DPI): Promise<PngPixelVerificationResult> {
  const base = { ...createInitialImageExportSettings(layout), padding: .5, showGroups: false, showLegends: false,
    showTitleInImage: false, showAuthorInImage: false, ...overrides }
  const documentResult = await generatePngImage(layout, { ...base, background: 'document' }, preset, dpi)
  const transparentResult = await generatePngImage(layout, { ...base, background: 'transparent' }, preset, dpi)
  try {
    return { document: await sample(documentResult.blob, 1, 1), transparent: await sample(transparentResult.blob, 1, 1),
      width: documentResult.bounds.width, height: documentResult.bounds.height }
  } finally {
    releasePngImage(documentResult)
    releasePngImage(transparentResult)
  }
}
