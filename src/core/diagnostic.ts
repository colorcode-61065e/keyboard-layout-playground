export type DiagnosticValue = string | number | boolean

/** Locale-independent metadata carried by diagnostics across Core and UI boundaries. */
export interface DiagnosticMetadata {
  readonly values?: Readonly<Record<string, DiagnosticValue>>
  readonly details?: string
}
