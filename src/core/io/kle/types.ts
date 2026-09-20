import type { KeyboardLayout } from '../../model/layout'
import type { DiagnosticMetadata } from '../../diagnostic'

export interface KleImportIssue extends DiagnosticMetadata {
  severity: 'parse-error' | 'error' | 'warning' | 'info'
  code: string
  path: string
  message: string
  entityId?: string
}

export type KleImportResult =
  | { ok: true; layout: KeyboardLayout; issues: readonly KleImportIssue[] }
  | { ok: false; issues: readonly KleImportIssue[] }

export type KleExportIssue = KleImportIssue
export type KleExportResult =
  | { ok: true; text: string; issues: readonly KleExportIssue[] }
  | { ok: false; issues: readonly KleExportIssue[] }

/** Declared generated-path losses; independent comparison applies these to the model. */
export type KleChannel = 'profile' | 'color' | 'mount' | 'brand' | 'type'
export interface KleLegendLoss { colors: readonly number[]; sizes: readonly number[] }
export interface KleExportPolicy {
  dropped: readonly KleChannel[]
  legends: readonly KleLegendLoss[]
}
