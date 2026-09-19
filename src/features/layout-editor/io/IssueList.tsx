import type { TomlImportIssue } from '../../../core/io/toml/types'
import { issueCounts } from './importSession'
import { useTranslation } from 'react-i18next'
import '../../../app/i18n/i18n'
import type { TranslationKey } from '../../../app/i18n/resources'

interface IssueLike {
  readonly severity: string
  readonly code: string
  readonly message: string
  readonly path: string
  readonly entityId?: string
  readonly line?: number
  readonly column?: number
}

const ISSUE_KEYS: Readonly<Record<string, { key: TranslationKey; required?: readonly ('entityId')[] }>> = {
  'switch.missing': { key: 'issue.known.switchMissing' },
  'switch.incompatible_width': { key: 'issue.known.switchIncompatibleWidth', required: ['entityId'] },
  'kle.export.groups_loss': { key: 'issue.known.kleGroupsLoss' },
}

export function IssueMessage({ issue, compact = false }: { issue: IssueLike; compact?: boolean }) {
  const { t } = useTranslation()
  const descriptor = ISSUE_KEYS[issue.code]
  if (!descriptor || descriptor.required?.some(field => issue[field] === undefined)) return <>{issue.message}</>
  const translated = t(descriptor.key, { entityId: issue.entityId })
  if (compact) return <>{translated}<details><summary>{t('issue.original')}</summary><span>{issue.message}</span></details></>
  return <><p>{translated}</p><details><summary>{t('issue.details')}</summary>
    <div><strong>{t('issue.original')}:</strong> {issue.message}</div></details></>
}

/** Presentation only: preserve adapter order, severity, code and supplied locations. */
export function IssueList({ issues, kind = 'import' }: { issues: readonly TomlImportIssue[]; kind?: 'import' | 'export' }) {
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
