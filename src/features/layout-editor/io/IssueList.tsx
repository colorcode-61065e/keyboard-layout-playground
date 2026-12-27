import type { Ref } from 'react'
import type { TomlImportIssue } from '../../../core/io/toml/types'
import { issueCounts } from './importSession'
import { useTranslation } from 'react-i18next'
import '../../../shared/i18n/i18n'
import type { DiagnosticValue } from '../../../core/diagnostic'
import { presentIssue } from './issuePresentation'
import type { IssueSummaryKeys } from './issuePresentation'

interface IssueLike {
  readonly severity: 'error' | 'warning' | 'info' | 'parse-error'
  readonly code: string
  readonly message: string
  readonly path: string
  readonly entityId?: string
  readonly line?: number
  readonly column?: number
  readonly details?: string
  readonly values?: Readonly<Record<string, DiagnosticValue>>
}

export function IssueMessage({ issue, compact = false, summaryKeys }: { issue: IssueLike; compact?: boolean; summaryKeys?: IssueSummaryKeys }) {
  const { t } = useTranslation()
  const presentation = presentIssue(issue, t, summaryKeys)
  if (!presentation.detail) return <>{presentation.summary}</>
  if (compact) return <>{presentation.summary}<details><summary>{t('issue.original')}</summary><span>{presentation.detail}</span></details></>
  return <><p>{presentation.summary}</p><details><summary>{t('issue.details')}</summary>
    <div><strong>{t('issue.original')}:</strong> {presentation.detail}</div></details></>
}

/** Presentation only: preserve adapter order, severity, code and supplied locations. */
export function IssueList({ issues, kind = 'import', summaryKeys, ref }: { issues: readonly (TomlImportIssue | IssueLike)[]; kind?: 'import' | 'export'
  summaryKeys?: IssueSummaryKeys
  /** Given by a caller that moves the focus to the list. */
  ref?: Ref<HTMLElement> }) {
  const { t } = useTranslation()
  const counts = issueCounts(issues)
  return <section ref={ref} tabIndex={ref ? -1 : undefined} className="io-issues" aria-label={t(kind === 'import' ? 'issue.importHeading' : 'issue.exportHeading')}>
    <p>{t('issue.errorCount', { count: counts.errors })} · {t('issue.warningCount', { count: counts.warnings })} · {t('issue.infoCount', { count: counts.infos })}</p>
    {issues.length === 0 ? <p>{t('issue.none')}</p> : <ol>{issues.map((issue, index) =>
      <li key={index} data-severity={issue.severity}>
        <strong>{t(issue.severity === 'parse-error' ? 'issue.severity.parseError' : `issue.severity.${issue.severity}`)}</strong> · <code>{issue.code}</code>
        <IssueMessage issue={issue} summaryKeys={summaryKeys} />
        {issue.entityId !== undefined && <div>{t('issue.target')}: {issue.entityId}</div>}
        {issue.path && <div>{t('issue.path')}: <code>{issue.path}</code></div>}
        {(issue.line !== undefined || issue.column !== undefined) && <div>{[
          issue.line === undefined ? undefined : t('issue.line', { line: issue.line }),
          issue.column === undefined ? undefined : t('issue.column', { column: issue.column }),
        ].filter(value => value !== undefined).join(' · ')}</div>}
      </li>)}</ol>}
  </section>
}
