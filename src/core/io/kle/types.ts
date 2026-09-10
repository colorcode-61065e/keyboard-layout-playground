import type { KeyboardLayout } from '../../model/layout'

export interface KleImportIssue {
  severity: 'parse-error' | 'error' | 'warning' | 'info'
  code: string
  path: string
  message: string
  entityId?: string
}

export type KleImportResult =
  | { ok: true; layout: KeyboardLayout; issues: readonly KleImportIssue[] }
  | { ok: false; issues: readonly KleImportIssue[] }
