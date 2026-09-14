import { pushKeyHistory } from './history'
import type { HistoryState } from './history'
import { revalidateTomlRunHints } from '../io/toml/runHints'
import type { Key, KeyboardLayout } from '../model/layout'
import { hasValidationErrors, validateKeyboardLayout } from '../validation/layout'
import type { ValidationIssue } from '../validation/layout'

export type PropertyTransactionStatus = 'committed' | 'noop' | 'rejected'

export interface PropertyTransactionResult {
  readonly status: PropertyTransactionStatus
  readonly layout: KeyboardLayout
  readonly history: HistoryState
  readonly issues: readonly ValidationIssue[]
}

export interface KeyPropertyOperation {
  readonly keyId: string
  readonly update: (key: Key) => Key
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return false
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length
      && a.every((value, index) => valuesEqual(value, b[index]))
  }
  const ak = Object.keys(a as object).sort()
  const bk = Object.keys(b as object).sort()
  return ak.length === bk.length && ak.every((key, index) => key === bk[index]
    && valuesEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]))
}

function withRevalidatedHints(layout: KeyboardLayout, affectedKeyIds: readonly string[]): KeyboardLayout {
  const hints = revalidateTomlRunHints(layout, affectedKeyIds)
  return hints === undefined ? { ...layout, tomlRunHints: undefined } : { ...layout, tomlRunHints: hints }
}

/**
 * Shared Formal-property path: completed candidate -> Semantic Validation -> Run Hint -> one History entry.
 * The operation must build a complete Key union; rejected candidates never escape into the document.
 */
export function commitKeyProperty(layout: KeyboardLayout, history: HistoryState,
  operation: KeyPropertyOperation): PropertyTransactionResult {
  const index = layout.keys.findIndex(key => key.id === operation.keyId)
  if (index < 0) throw new RangeError('Property transaction requires an existing Key')
  const before = layout.keys[index]
  const candidate = operation.update(before)
  if (candidate.id !== before.id) throw new RangeError('Property transaction cannot rename a Key')
  if (valuesEqual(before, candidate)) {
    return { status: 'noop', layout, history, issues: validateKeyboardLayout(layout) }
  }
  const keys = layout.keys.map((key, keyIndex) => keyIndex === index ? candidate : key)
  const next = withRevalidatedHints({ ...layout, keys }, [before.id])
  const issues = validateKeyboardLayout(next)
  if (hasValidationErrors(issues)) return { status: 'rejected', layout, history, issues }
  return { status: 'committed', layout: next, history: pushKeyHistory(history, [before], [candidate]), issues }
}
