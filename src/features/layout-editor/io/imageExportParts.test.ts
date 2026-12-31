import { expect, it, vi } from 'vitest'
import { createDefaultLayout } from '../../../core/model/defaults'
import { createInitialImageExportSettings, INITIAL_IMAGE_CASE, INITIAL_IMAGE_DESK } from '../../../core/rendering/imageExport'
import { appI18n } from '../../../shared/i18n/i18n'
import { loadImageParts } from './imageExportParts'

vi.mock('./deskParts', () => { throw new Error('offline') })
const settings = createInitialImageExportSettings(createDefaultLayout({ name: '' }))

it('loads nothing for a plain image, and only the case for one with a case', async () => {
  expect(await loadImageParts(settings)).toEqual({})
  expect(Object.keys(await loadImageParts({ ...settings, case: { ...INITIAL_IMAGE_CASE, show: true } }))).toEqual(['caseVisual'])
})

it('says so when the code for a desk does not load', async () => {
  await expect(loadImageParts({ ...settings, desk: { ...INITIAL_IMAGE_DESK, show: true } })).rejects.toMatchObject({
    issues: [{ severity: 'error', code: 'image.code_load_failed' }] })
  for (const lng of ['ja', 'en']) expect(appI18n.exists('issue.known.imageCodeLoadFailed', { lng })).toBe(true)
})
