import type { ImageExportParts, ImageExportSettings } from '../../../core/rendering/imageExport'
import { ImageExportFailure } from './imageExportFailure'

export interface LoadedImageParts extends ImageExportParts {
  readonly deskVisual?: typeof import('../rendering/DeskVisual')
}

/** The code that only an image with a case or a desk needs, so that it is not in the first load. */
export async function loadImageParts(settings: ImageExportSettings): Promise<LoadedImageParts> {
  if (!settings.case?.show && !settings.desk?.show) return {}
  try {
    const [caseVisual, desk] = await Promise.all([
      settings.case?.show ? import('../../../core/rendering/caseVisual') : undefined,
      settings.desk?.show ? import('./deskParts') : undefined,
    ])
    return { caseVisual, ...(desk ? { deskScene: desk.deskScene, deskVisual: desk.deskVisual } : {}) }
  } catch (error) {
    throw new ImageExportFailure([{ severity: 'error', code: 'image.code_load_failed', path: 'image',
      message: `Loading what draws the case or the desk failed: ${error instanceof Error ? error.message : String(error)}` }])
  }
}
