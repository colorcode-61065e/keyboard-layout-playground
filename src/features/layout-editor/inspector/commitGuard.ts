import type { SelectionState } from '../../../core/editor/selectionState'

export function canCommitKeyProperty(options: {
  readonly canvasPointerDown: boolean
  readonly moveIdle: boolean
  readonly controlIdle: boolean
  readonly selection: SelectionState
  readonly keyId: string
}): boolean {
  return !options.canvasPointerDown && options.moveIdle && options.controlIdle
    && options.selection.selectedKeyIds.length === 1
    && options.selection.selectedKeyIds[0] === options.keyId
}
