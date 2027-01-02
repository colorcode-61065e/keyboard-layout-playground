import { pushDocumentHistory } from './history'
import type { HistoryState } from './history'
import { revalidateTomlRunHints } from '../io/toml/runHints'
import { layoutItems } from '../model/items'
import type { KeyboardLayout } from '../model/layout'
import { hasValidationErrors, validateKeyboardLayout } from '../validation/layout'
import type { ValidationIssue } from '../validation/layout'

export type DocumentTransactionStatus = 'committed' | 'noop' | 'rejected'

export interface DocumentOperation {
  readonly affectedKeyIds: readonly string[] | 'all'
  readonly update: (layout: KeyboardLayout) => KeyboardLayout
}

export interface DocumentTransactionResult {
  readonly status: DocumentTransactionStatus
  readonly layout: KeyboardLayout
  readonly history: HistoryState
  readonly issues: readonly ValidationIssue[]
}

export function documentValuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return false
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length
      && a.every((value, index) => documentValuesEqual(value, b[index]))
  }
  const ak = Object.keys(a as object).sort()
  const bk = Object.keys(b as object).sort()
  return ak.length === bk.length && ak.every((key, index) => key === bk[index]
    && documentValuesEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]))
}

function withRevalidatedHints(layout: KeyboardLayout, affectedKeyIds: readonly string[]): KeyboardLayout {
  if (affectedKeyIds.length === 0) return layout
  const hints = revalidateTomlRunHints(layout, affectedKeyIds)
  return hints === undefined ? { ...layout, tomlRunHints: undefined } : { ...layout, tomlRunHints: hints }
}

/**
 * Shared whole-document commit path. Operations receive an owned clone so neither the current
 * document nor any prior History snapshot can be mutated by an operation implementation.
 */
export function commitDocument(layout: KeyboardLayout, history: HistoryState,
  operation: DocumentOperation): DocumentTransactionResult {
  const owned = structuredClone(layout)
  const candidate = structuredClone(operation.update(owned))
  if (documentValuesEqual(layout, candidate)) {
    return { status: 'noop', layout, history, issues: validateKeyboardLayout(layout) }
  }
  const affectedKeyIds = operation.affectedKeyIds === 'all' ? layoutItems(layout).map(key => key.id) : operation.affectedKeyIds
  const next = withRevalidatedHints(candidate, affectedKeyIds)
  const issues = validateKeyboardLayout(next)
  if (hasValidationErrors(issues)) return { status: 'rejected', layout, history, issues }
  return { status: 'committed', layout: next,
    history: pushDocumentHistory(history, layout, next, affectedKeyIds), issues }
}
