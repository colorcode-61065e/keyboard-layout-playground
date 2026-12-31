import type { ImageExportIssue } from '../../../core/rendering/imageExport'

export class ImageExportFailure extends Error {
  readonly issues: readonly ImageExportIssue[]
  constructor(issues: readonly ImageExportIssue[]) {
    super(issues[0]?.message ?? 'Image export failed.')
    this.name = 'ImageExportFailure'
    this.issues = issues
  }
}
