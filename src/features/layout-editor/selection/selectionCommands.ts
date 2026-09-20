import {
  addSelectedKey,
  removeSelectedKey,
  selectKey,
  selectKeys,
} from '../../../core/editor/selectionState'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { EditorHitTarget } from '../../../core/editor/hitTest'
import type { KeyboardLayout } from '../../../core/model/layout'

/** UI adapter only: all ordering and Active Key invariants remain owned by the Core runtime. */
export function applySelectionTarget(
  layout: Pick<KeyboardLayout, 'keys'>,
  selection: SelectionState,
  target: EditorHitTarget,
  shiftKey: boolean,
): SelectionState {
  if (target.type === 'background') return shiftKey ? selection : selectKeys(layout.keys, [])
  if (target.type === 'key') {
    if (!shiftKey) return selectKey(layout.keys, target.keyId)
    return selection.selectedKeyIds.includes(target.keyId)
      ? removeSelectedKey(layout.keys, selection, target.keyId)
      : addSelectedKey(layout.keys, selection, target.keyId)
  }
  const memberIds = layout.keys.filter(key => key.groupId === target.groupId).map(key => key.id)
  if (memberIds.length === 0) return selection
  if (!shiftKey) return selectKeys(layout.keys, memberIds)
  const members = new Set(memberIds)
  const allSelected = memberIds.every(id => selection.selectedKeyIds.includes(id))
  return selectKeys(layout.keys, allSelected
    ? selection.selectedKeyIds.filter(id => !members.has(id))
    : [...selection.selectedKeyIds, ...memberIds])
}
