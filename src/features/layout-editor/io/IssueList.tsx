import type { TomlImportIssue } from '../../../core/io/toml/types'
import { issueCounts } from './importSession'

/** Presentation only: preserve adapter order, severity, code and supplied locations. */
export function IssueList({ issues, label = 'Import issues' }: { issues: readonly TomlImportIssue[]; label?: string }) {
  const counts = issueCounts(issues)
  return <section className="io-issues" aria-label={label}>
    <p>{counts.errors} errors · {counts.warnings} warnings · {counts.infos} info</p>
    {issues.length === 0 ? <p>No issues.</p> : <ol>{issues.map((issue, index) =>
      <li key={index} data-severity={issue.severity}>
        <strong>{issue.severity}</strong> · <code>{issue.code}</code>
        <p>{issue.message}</p>
        {issue.entityId !== undefined && <div>Target: {issue.entityId}</div>}
        {issue.path && <div>Path: <code>{issue.path}</code></div>}
        {(issue.line !== undefined || issue.column !== undefined) && <div>{[
          issue.line === undefined ? undefined : `Line: ${issue.line}`,
          issue.column === undefined ? undefined : `Column: ${issue.column}`,
        ].filter(value => value !== undefined).join(' · ')}</div>}
      </li>)}</ol>}
  </section>
}
