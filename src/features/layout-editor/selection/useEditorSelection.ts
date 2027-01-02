import { useCallback, useEffect, useRef, useState } from 'react'
import { reconcileSelection, selectKeys } from '../../../core/editor/selectionState'
import type { SelectionState } from '../../../core/editor/selectionState'
import { layoutItems } from '../../../core/model/items'
import type { KeyboardLayout } from '../../../core/model/layout'
import type { GroupVisual } from '../../../core/rendering/types'
import { attachEditorSelectionInteractions } from './interactions'
import type { HoverTarget } from './interactions'

function sameSelection(a: SelectionState, b: SelectionState) {
  return a.activeKeyId === b.activeKeyId
    && a.selectedKeyIds.length === b.selectedKeyIds.length
    && a.selectedKeyIds.every((id, index) => id === b.selectedKeyIds[index])
}
function sameHover(a: HoverTarget, b: HoverTarget) {
  if (a === undefined || b === undefined) return a === b
  if (a.type === 'key' && b.type === 'key') return a.keyId === b.keyId
  if (a.type === 'group' && b.type === 'group') return a.groupId === b.groupId
  return false
}

export function useEditorSelection(
  svgRef: React.RefObject<SVGSVGElement | null>,
  layout: KeyboardLayout,
  groups: readonly GroupVisual[],
  initialSelection?: SelectionState,
  initialHover?: HoverTarget,
  attachInteractions = true,
) {
  const items = layoutItems(layout)
  const [storedSelection, setSelectionState] = useState<SelectionState>(() =>
    reconcileSelection(items, initialSelection ?? selectKeys(items, [])))
  const [storedHover, setHoverState] = useState<HoverTarget>(initialHover)
  const selection = reconcileSelection(items, storedSelection)
  const hover = storedHover?.type === 'key'
    ? (items.some(key => key.id === storedHover.keyId) ? storedHover : undefined)
    : storedHover?.type === 'group'
      ? (groups.some(group => group.groupId === storedHover.groupId) ? storedHover : undefined)
      : undefined
  const liveLayout = useRef(layout)
  const liveGroups = useRef(groups)
  const liveSelection = useRef(selection)

  const setSelection = useCallback((next: SelectionState, keys = layoutItems(liveLayout.current)) => {
    const reconciled = reconcileSelection(keys, next)
    liveSelection.current = reconciled
    setSelectionState(old => sameSelection(old, reconciled) ? old : reconciled)
  }, [])
  const setHover = useCallback((next: HoverTarget) => {
    setHoverState(old => sameHover(old, next) ? old : next)
  }, [])

  useEffect(() => {
    liveLayout.current = layout
    liveGroups.current = groups
    liveSelection.current = selection
  }, [groups, layout, selection])
  useEffect(() => {
    if (!attachInteractions) return
    const svg = svgRef.current
    if (!svg) return
    return attachEditorSelectionInteractions({ svg, keyboard: window,
      getLayout: () => liveLayout.current,
      getGroupAreas: () => liveGroups.current,
      getSelection: () => liveSelection.current,
      setSelection,
      setHover,
      isEditorFocused: () => document.activeElement === svg })
  }, [attachInteractions, setHover, setSelection, svgRef])
  return { selection, hover, setSelection, setHover }
}
