import { pushKeyHistory } from './history'
import type { HistoryState } from './history'
import { revalidateTomlRunHints } from '../io/toml/runHints'
import type { Key, KeyboardLayout } from '../model/layout'
import { hasValidationErrors, validateKeyboardLayout } from '../validation/layout'
import type { ValidationIssue } from '../validation/layout'
import { documentValuesEqual } from './documentTransaction'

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
  return commitKeyProperties(layout, history, [operation])
}

/** Atomic Property edit across selected Keys, with the same validation/compatibility path as a single Key. */
export function commitKeyProperties(layout: KeyboardLayout, history: HistoryState,
  operations: readonly KeyPropertyOperation[]): PropertyTransactionResult {
  const ids = operations.map(operation => operation.keyId)
  if (new Set(ids).size !== ids.length) throw new RangeError('Property transaction requires unique Keys')
  const changes = operations.flatMap(operation => {
    const before = layout.keys.find(key => key.id === operation.keyId)
    if (!before) throw new RangeError('Property transaction requires an existing Key')
    const candidate = operation.update(before)
    if (candidate.id !== before.id) throw new RangeError('Property transaction cannot rename a Key')
    return documentValuesEqual(before, candidate) ? [] : [{ before, candidate }]
  })
  if (changes.length === 0) return { status: 'noop', layout, history, issues: validateKeyboardLayout(layout) }
  const replacements = new Map(changes.map(change => [change.before.id, change.candidate]))
  const keys = layout.keys.map(key => replacements.get(key.id) ?? key)
  const next = withRevalidatedHints({ ...layout, keys }, changes.map(change => change.before.id))
  const issues = validateKeyboardLayout(next)
  if (hasValidationErrors(issues)) return { status: 'rejected', layout, history, issues }
  return { status: 'committed', layout: next, history: pushKeyHistory(history,
    changes.map(change => change.before), changes.map(change => change.candidate)), issues }
}
