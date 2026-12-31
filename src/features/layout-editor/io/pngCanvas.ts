import { pngPixelsPerMetre } from '../../../core/rendering/imageExport'
import type { ImageExportIssue, PngDpi } from '../../../core/rendering/imageExport'
import { withPngPixelsPerMetre } from '../../../core/rendering/pngDensity'
import { ImageExportFailure } from './svgImageExport'

function issue(message: string): ImageExportIssue {
  return { severity: 'error', code: 'image.png_blob_failed', message, path: 'canvas' }
}

function encodeCanvas(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    try {
      canvas.toBlob(blob => {
        if (blob?.type === 'image/png') resolve(blob)
        else reject(new ImageExportFailure([issue('Canvas returned no valid PNG Blob.')]))
      }, 'image/png')
    } catch (error) {
      reject(new ImageExportFailure([issue(
        `PNG encoding failed: ${error instanceof Error ? error.message : 'Unexpected failure.'}`)]))
    }
  })
}

/** The canvas as a PNG file that states `dpi`, the resolution the canvas was drawn at, or none. */
export async function canvasToPngBlob(canvas: HTMLCanvasElement, dpi: PngDpi | undefined): Promise<Blob> {
  const encoded = await encodeCanvas(canvas)
  const png = withPngPixelsPerMetre(new Uint8Array(await encoded.arrayBuffer()), dpi && pngPixelsPerMetre(dpi))
  if (!png) throw new ImageExportFailure([issue('Canvas returned data that is not a complete PNG.')])
  return new Blob([png], { type: 'image/png' })
}
