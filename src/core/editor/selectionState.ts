export interface SelectionState {
  readonly selectedKeyIds: readonly string[]
  readonly activeKeyId?: string
}

type ModelKeys = readonly { readonly id: string }[]

/** Reconcile stale IDs, deduplicate, and use model order rather than selection order. */
export function reconcileSelection(keys: ModelKeys, selection: SelectionState): SelectionState {
  const requested = new Set(selection.selectedKeyIds)
  const ids = [...new Set(keys.filter(key => requested.has(key.id)).map(key => key.id))]
  const activeKeyId = selection.activeKeyId !== undefined && ids.includes(selection.activeKeyId)
    ? selection.activeKeyId : ids[0]
  return { selectedKeyIds: ids, ...(activeKeyId === undefined ? {} : { activeKeyId }) }
}

/** Range and Group UI selections share this operation; unknown IDs are filtered out. */
export function selectKeys(keys: ModelKeys, ids: readonly string[]): SelectionState {
  return reconcileSelection(keys, { selectedKeyIds: ids })
}

export function selectKey(keys: ModelKeys, id: string): SelectionState {
  if (!keys.some(key => key.id === id)) throw new RangeError('Selected Key must exist')
  return { selectedKeyIds: [id], activeKeyId: id }
}

export function addSelectedKey(keys: ModelKeys, selection: SelectionState, id: string): SelectionState {
  selectKey(keys, id)
  return reconcileSelection(keys, { selectedKeyIds: [...selection.selectedKeyIds, id], activeKeyId: id })
}

/** Removing an already absent ID is harmless, as in deletion reconciliation. */
export function removeSelectedKey(keys: ModelKeys, selection: SelectionState, id: string): SelectionState {
  return reconcileSelection(keys, { ...selection, selectedKeyIds: selection.selectedKeyIds.filter(selected => selected !== id) })
}
