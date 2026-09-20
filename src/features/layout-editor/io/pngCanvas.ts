import type { ImageExportIssue } from '../../../core/rendering/imageExport'
import { ImageExportFailure } from './svgImageExport'

function issue(message: string): ImageExportIssue {
  return { severity: 'error', code: 'image.png_blob_failed', message, path: 'canvas' }
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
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
