import type { TomlImportIssue } from '../../../core/io/toml/types'
import { issueCounts } from './importSession'
import { useTranslation } from 'react-i18next'
import '../../../app/i18n/i18n'
import type { TranslationKey } from '../../../app/i18n/resources'

interface IssueLike {
  readonly severity: 'error' | 'warning' | 'info' | 'parse-error'
  readonly code: string
  readonly message: string
  readonly path: string
  readonly entityId?: string
  readonly line?: number
  readonly column?: number
  readonly details?: string
  readonly values?: Readonly<Record<string, string | number>>
}

const ISSUE_KEYS: Readonly<Record<string, { key: TranslationKey; required?: readonly string[] }>> = {
  'switch.missing': { key: 'issue.known.switchMissing' },
  'switch.incompatible_width': { key: 'issue.known.switchIncompatibleWidth', required: ['entityId'] },
  'kle.export.groups_loss': { key: 'issue.known.kleGroupsLoss' },
  'image.empty': { key: 'issue.known.imageEmpty' },
  'image.invalid_padding': { key: 'issue.known.imageInvalidPadding' },
  'image.invalid_group_opacity': { key: 'issue.known.imageInvalidGroupStrength' },
  'image.invalid_text_character': { key: 'issue.known.imageInvalidText' },
  'image.semantic_error': { key: 'issue.known.imageSemanticError' },
  'image.font_load_failed': { key: 'issue.known.imageFontLoadFailed' },
  'image.font_load_timeout': { key: 'issue.known.imageFontLoadTimeout' },
  'image.font_fetch_failed': { key: 'issue.known.imageFontFetchFailed' },
  'image.font_fetch_timeout': { key: 'issue.known.imageFontFetchTimeout' },
  'image.font_license_blocked': { key: 'issue.known.imageFontLicenseBlocked' },
  'image.font_unsupported_png': { key: 'issue.known.imageFontUnsupportedPng' },
  'image.font_response_invalid': { key: 'issue.known.imageFontResponseInvalid' },
  'image.font_decode_failed': { key: 'issue.known.imageFontDecodeFailed' },
  'image.canvas_unavailable': { key: 'issue.known.imageCanvasUnavailable' },
  'image.png_blob_failed': { key: 'issue.known.imagePngBlobFailed' },
  'image.png_decode_failed': { key: 'issue.known.imagePngDecodeFailed' },
  'image.png_dimension_mismatch': { key: 'issue.known.imagePngDimensionMismatch' },
  'image.invalid_resolution': { key: 'issue.known.imageInvalidResolution' },
  'image.png_size_limit': { key: 'issue.known.imagePngSizeLimit', required: ['width', 'height', 'maxLongEdge', 'maxPixels'] },
  'image.measurement_failed': { key: 'issue.known.imageMeasurementFailed' },
  'image.invalid_bounds': { key: 'issue.known.imageInvalidBounds' },
  'image.serialize_failed': { key: 'issue.known.imageSerializeFailed' },
  'image.decode_failed': { key: 'issue.known.imageDecodeFailed' },
}

export function IssueMessage({ issue, compact = false }: { issue: IssueLike; compact?: boolean }) {
  const { t } = useTranslation()
  const descriptor = ISSUE_KEYS[issue.code]
  if (!descriptor || descriptor.required?.some(field => (field === 'entityId' ? issue.entityId : issue.values?.[field]) === undefined)) return <>{issue.message}</>
  const translated = t(descriptor.key, { entityId: issue.entityId, ...issue.values })
  if (compact) return <>{translated}<details><summary>{t('issue.original')}</summary><span>{issue.message}</span></details></>
  return <><p>{translated}</p><details><summary>{t('issue.details')}</summary>
    <div><strong>{t('issue.original')}:</strong> {issue.details ?? issue.message}</div></details></>
}

/** Presentation only: preserve adapter order, severity, code and supplied locations. */
export function IssueList({ issues, kind = 'import' }: { issues: readonly (TomlImportIssue | IssueLike)[]; kind?: 'import' | 'export' }) {
  const { t } = useTranslation()
  const counts = issueCounts(issues)
  return <section className="io-issues" aria-label={t(kind === 'import' ? 'issue.importHeading' : 'issue.exportHeading')}>
    <p>{t('issue.errorCount', { count: counts.errors })} · {t('issue.warningCount', { count: counts.warnings })} · {t('issue.infoCount', { count: counts.infos })}</p>
    {issues.length === 0 ? <p>{t('issue.none')}</p> : <ol>{issues.map((issue, index) =>
      <li key={index} data-severity={issue.severity}>
        <strong>{t(issue.severity === 'parse-error' ? 'issue.severity.parseError' : `issue.severity.${issue.severity}`)}</strong> · <code>{issue.code}</code>
        <IssueMessage issue={issue} />
        {issue.entityId !== undefined && <div>{t('issue.target')}: {issue.entityId}</div>}
        {issue.path && <div>{t('issue.path')}: <code>{issue.path}</code></div>}
        {(issue.line !== undefined || issue.column !== undefined) && <div>{[
          issue.line === undefined ? undefined : t('issue.line', { line: issue.line }),
          issue.column === undefined ? undefined : t('issue.column', { column: issue.column }),
        ].filter(value => value !== undefined).join(' · ')}</div>}
      </li>)}</ol>}
  </section>
}
