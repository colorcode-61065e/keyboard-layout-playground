import { applyGeometryPatch } from '../../../core/editor/history'
import type { KeyGeometrySnapshot } from '../../../core/geometry/selection'
import type { KeyboardLayout } from '../../../core/model/layout'
import type { KeyPropertyOperation } from '../../../core/editor/propertyTransaction'

/** Editor-only projection. The Formal Layout and all non-geometry Key fields remain untouched. */
export function projectGeometryPreview(layout: KeyboardLayout, preview: readonly KeyGeometrySnapshot[] | undefined): KeyboardLayout {
  if (preview === undefined) return layout
  return { ...layout, keys: applyGeometryPatch(layout.keys, preview) }
}

/** Phase 9B compatibility alias. */
export const projectMovePreview = projectGeometryPreview

/**
 * Editor-only projection of a Key property edit in progress, such as a slider being dragged: the canvas
 * shows it at once while the Formal Layout and History wait for the release. An edit that cannot apply
 * shows nothing.
 */
export function projectPropertyPreview(layout: KeyboardLayout,
  operations: KeyPropertyOperation | readonly KeyPropertyOperation[] | undefined): KeyboardLayout {
  if (operations === undefined) return layout
  const byKey = new Map((Array.isArray(operations) ? operations : [operations] as const).map(operation => [operation.keyId, operation]))
  let changed = false
  const keys = layout.keys.map(key => {
    const operation = byKey.get(key.id)
    if (!operation) return key
    try {
      const candidate = operation.update(key)
      if (candidate === key || candidate.id !== key.id) return key
      changed = true
      return candidate
    } catch { return key }
  })
  return changed ? { ...layout, keys } : layout
}
