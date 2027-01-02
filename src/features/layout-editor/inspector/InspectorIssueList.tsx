import type { ValidationIssue } from '../../../core/validation/layout'
import { IssueMessage } from '../io/IssueList'

export function IssueList({ issues }: { issues: readonly ValidationIssue[] }) {
  if (issues.length === 0) return null
  return <ul className="inspector-issues">{issues.map((issue, index) => <li key={`${issue.code}:${issue.path}:${index}`}>
    <span aria-hidden="true">⚠</span> <IssueMessage issue={issue} compact /></li>)}</ul>
}
