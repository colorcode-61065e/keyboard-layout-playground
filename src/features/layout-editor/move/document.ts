import { applyGeometryPatch, pushHistory, redoDocument, undoDocument } from '../../../core/editor/history'
import type { HistoryState } from '../../../core/editor/history'
import type { GestureCommitResult } from '../../../core/editor/gesture'
import type { KeyboardLayout } from '../../../core/model/layout'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import type { ValidationIssue } from '../../../core/validation/layout'
import { revalidateTomlRunHints } from '../../../core/io/toml/runHints'

export interface GeometryDocumentResult {
  readonly layout: KeyboardLayout
  readonly history: HistoryState
  readonly issues: readonly ValidationIssue[]
}

function withGeometry(layout: KeyboardLayout, keys: KeyboardLayout['keys'], affectedKeyIds: readonly string[]): KeyboardLayout {
  const moved = { ...layout, keys }
  const hints = revalidateTomlRunHints(moved, affectedKeyIds)
  return hints === undefined ? { ...moved, tomlRunHints: undefined } : { ...moved, tomlRunHints: hints }
}

export function applyGeometryCommit(layout: KeyboardLayout, history: HistoryState, result: GestureCommitResult): GeometryDocumentResult {
  if (result.status !== 'committed') return { layout, history, issues: validateKeyboardLayout(layout) }
  const next = withGeometry(layout, applyGeometryPatch(layout.keys, result.patch), result.affectedKeyIds)
  return { layout: next, history: pushHistory(history, result), issues: validateKeyboardLayout(next) }
}

export function undoGeometry(layout: KeyboardLayout, history: HistoryState): GeometryDocumentResult {
  const entry = history.past.at(-1)
  if (entry === undefined) return { layout, history, issues: validateKeyboardLayout(layout) }
  const result = undoDocument(history, layout)
  const next = entry.kind === 'document' ? result.layout : withGeometry(result.layout, result.layout.keys, entry.targetKeyIds)
  return { layout: next, history: result.history, issues: validateKeyboardLayout(next) }
}

export function redoGeometry(layout: KeyboardLayout, history: HistoryState): GeometryDocumentResult {
  const entry = history.future.at(-1)
  if (entry === undefined) return { layout, history, issues: validateKeyboardLayout(layout) }
  const result = redoDocument(history, layout)
  const next = entry.kind === 'document' ? result.layout : withGeometry(result.layout, result.layout.keys, entry.targetKeyIds)
  return { layout: next, history: result.history, issues: validateKeyboardLayout(next) }
}

/** Phase 9B compatibility aliases; the transaction is geometry-generic. */
export const applyMoveCommit = applyGeometryCommit
export const undoMove = undoGeometry
export const redoMove = redoGeometry
