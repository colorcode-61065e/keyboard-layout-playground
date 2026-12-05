import { ParseError } from 'toml-eslint-parser'
import { parseTomlValues } from './parser'
import { summarizeMissingSwitchMounts, validateKeyboardLayout } from '../../validation/layout'
import { validateTomlSchema } from './schema'
import { normalizeToml } from './normalize'
import type { TomlImportResult } from './types'
export type { TomlImportIssue, TomlImportResult } from './types'

/** Import only: ordinary input errors are results, never partially accepted layouts. */
export function importToml(text: string): TomlImportResult {
  let parsed: unknown
  try {
    // Explicit TOML 1.0 grammar, no extensions. Keep integer/float types until schema checks.
    parsed = parseTomlValues(text)
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Invalid TOML syntax.'
    return { ok: false, issues: [{ severity: 'parse-error', code: 'toml.syntax', path: '',
      // Keep parser-specific errors behind the existing issue contract.
      message: detail, details: detail,
      ...(error instanceof ParseError ? { line: error.lineNumber, column: error.column } : {}),
    }] }
  }
  const schema = validateTomlSchema(parsed)
  if (schema.document === undefined) return { ok: false, issues: schema.issues }
  const normalized = normalizeToml(schema.document)
  if (normalized.issues.length) return { ok: false, issues: normalized.issues }
  const issues = summarizeMissingSwitchMounts(normalized.layout, validateKeyboardLayout(normalized.layout))
  if (issues.some(issue => issue.severity === 'error')) return { ok: false, issues }
  return { ok: true, layout: normalized.layout, issues }
}
