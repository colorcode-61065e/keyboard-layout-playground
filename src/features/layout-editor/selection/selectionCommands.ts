import {
  addSelectedKey,
  removeSelectedKey,
  selectKey,
  selectKeys,
} from '../../../core/editor/selectionState'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { EditorHitTarget } from '../../../core/editor/hitTest'
import { layoutItems } from '../../../core/model/items'
import type { KeyboardLayout } from '../../../core/model/layout'

/** UI adapter only: all ordering and Active Key invariants remain owned by the Core runtime. */
export function applySelectionTarget(
  layout: Pick<KeyboardLayout, 'keys' | 'parts'>,
  selection: SelectionState,
  target: EditorHitTarget,
  shiftKey: boolean,
): SelectionState {
  const items = layoutItems(layout)
  if (target.type === 'background') return shiftKey ? selection : selectKeys(items, [])
  if (target.type === 'key') {
    if (!shiftKey) return selectKey(items, target.keyId)
    return selection.selectedKeyIds.includes(target.keyId)
      ? removeSelectedKey(items, selection, target.keyId)
      : addSelectedKey(items, selection, target.keyId)
  }
  const memberIds = items.filter(key => key.groupId === target.groupId).map(key => key.id)
  if (memberIds.length === 0) return selection
  if (!shiftKey) return selectKeys(items, memberIds)
  const members = new Set(memberIds)
  const allSelected = memberIds.every(id => selection.selectedKeyIds.includes(id))
  return selectKeys(items, allSelected
    ? selection.selectedKeyIds.filter(id => !members.has(id))
    : [...selection.selectedKeyIds, ...memberIds])
}
