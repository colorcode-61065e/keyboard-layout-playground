import { hasValidationErrors, summarizeMissingSwitchMounts, validateKeyboardLayout } from '../../validation/layout'
import { deserializeKleSerializedData } from './deserializer'
import type { KleDeserializedKeyboard } from './deserializer'
import { normalizeKle } from './normalize'
import type { KleImportResult } from './types'
export type { KleImportIssue, KleImportResult } from './types'

/** Standard JSON only. No partial layout escapes syntax, KLE format or semantic errors. */
export function importKle(text: string): KleImportResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Invalid JSON syntax.'
    return { ok: false, issues: [{ severity: 'parse-error', code: 'kle.json_syntax', path: '',
      message: detail, details: detail,
    }] }
  }
  let originalRows: unknown
  let intermediate: KleDeserializedKeyboard
  try {
    // Preserve all source metadata/rows/unknown fields before deserialization.
    originalRows = structuredClone(parsed)
    intermediate = deserializeKleSerializedData(parsed)
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Invalid KLE Serialized Data.'
    return { ok: false, issues: [{ severity: 'error', code: 'kle.invalid_data', path: '',
      message: detail, details: detail,
    }] }
  }
  const { layout, issues: adapterIssues } = normalizeKle(intermediate)
  const semanticIssues = summarizeMissingSwitchMounts(layout, validateKeyboardLayout(layout))
  const issues = [...adapterIssues, ...semanticIssues]
  if (hasValidationErrors(semanticIssues)) return { ok: false, issues }
  layout.kleRoundTrip = { originalRows }
  return { ok: true, layout, issues }
}
