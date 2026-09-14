import { applyGeometryPatch, pushHistory, redo, undo } from '../../../core/editor/history'
import type { HistoryState } from '../../../core/editor/history'
import type { GestureCommitResult } from '../../../core/editor/gesture'
import type { KeyboardLayout } from '../../../core/model/layout'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import type { ValidationIssue } from '../../../core/validation/layout'
import { revalidateTomlRunHints } from '../../../core/io/toml/runHints'

export interface MoveDocumentResult {
  readonly layout: KeyboardLayout
  readonly history: HistoryState
  readonly issues: readonly ValidationIssue[]
}

function withGeometry(layout: KeyboardLayout, keys: KeyboardLayout['keys'], affectedKeyIds: readonly string[]): KeyboardLayout {
  const moved = { ...layout, keys }
  const hints = revalidateTomlRunHints(moved, affectedKeyIds)
  return hints === undefined ? { ...moved, tomlRunHints: undefined } : { ...moved, tomlRunHints: hints }
}

export function applyMoveCommit(layout: KeyboardLayout, history: HistoryState, result: GestureCommitResult): MoveDocumentResult {
  if (result.status !== 'committed') return { layout, history, issues: validateKeyboardLayout(layout) }
  const next = withGeometry(layout, applyGeometryPatch(layout.keys, result.patch), result.affectedKeyIds)
  return { layout: next, history: pushHistory(history, result), issues: validateKeyboardLayout(next) }
}

export function undoMove(layout: KeyboardLayout, history: HistoryState): MoveDocumentResult {
  const entry = history.past.at(-1)
  if (entry === undefined) return { layout, history, issues: validateKeyboardLayout(layout) }
  const result = undo(history, layout.keys)
  const next = withGeometry(layout, [...result.geometry], entry.targetKeyIds)
  return { layout: next, history: result.history, issues: validateKeyboardLayout(next) }
}

export function redoMove(layout: KeyboardLayout, history: HistoryState): MoveDocumentResult {
  const entry = history.future.at(-1)
  if (entry === undefined) return { layout, history, issues: validateKeyboardLayout(layout) }
  const result = redo(history, layout.keys)
  const next = withGeometry(layout, [...result.geometry], entry.targetKeyIds)
  return { layout: next, history: result.history, issues: validateKeyboardLayout(next) }
}
