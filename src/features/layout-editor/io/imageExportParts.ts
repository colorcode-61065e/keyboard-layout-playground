import type { DeskColor, ImageDeskSettings, ImageExportParts, ImageExportSettings } from '../../../core/rendering/imageExport'
import type { DeskPictures } from './deskPictures'
import { ImageExportFailure } from './imageExportFailure'

export interface LoadedImageParts extends ImageExportParts {
  readonly deskVisual?: typeof import('../rendering/DeskVisual')
  readonly deskPictures?: typeof import('./deskPictures')
}

/** The code that only an image with a case or a desk needs, so that it is not in the first load. */
export async function loadImageParts(settings: ImageExportSettings): Promise<LoadedImageParts> {
  if (!settings.case?.show && !settings.desk?.show) return {}
  try {
    const [caseVisual, desk] = await Promise.all([
      settings.case?.show ? import('../../../core/rendering/caseVisual') : undefined,
      settings.desk?.show ? import('./deskParts') : undefined,
    ])
    return { caseVisual, ...(desk ? { deskScene: desk.deskScene, deskVisual: desk.deskVisual, deskPictures: desk.deskPictures } : {}) }
  } catch (error) {
    throw loadFailure('what draws the case or the desk', error)
  }
}

/** The pictures of the desk. Only making an image needs them: they are not loaded with the code. */
export async function loadDeskPictures(color: DeskColor, aspectRatio: ImageDeskSettings['aspectRatio'], parts: LoadedImageParts, signal?: AbortSignal): Promise<DeskPictures> {
  if (!parts.deskPictures) throw new Error('What loads the pictures of the desk is not loaded.')
  try {
    return await parts.deskPictures.fetchDeskPictures(color, aspectRatio, signal)
  } catch (error) {
    if (signal?.aborted) throw error
    throw loadFailure('the pictures of the desk', error)
  }
}

const loadFailure = (what: string, error: unknown) => new ImageExportFailure([{ severity: 'error', code: 'image.code_load_failed', path: 'image',
  message: `Loading ${what} failed: ${error instanceof Error ? error.message : String(error)}` }])
