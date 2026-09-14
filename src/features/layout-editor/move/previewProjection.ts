import { applyGeometryPatch } from '../../../core/editor/history'
import type { KeyGeometrySnapshot } from '../../../core/geometry/selection'
import type { KeyboardLayout } from '../../../core/model/layout'

/** Editor-only projection. The Formal Layout and all non-geometry Key fields remain untouched. */
export function projectGeometryPreview(layout: KeyboardLayout, preview: readonly KeyGeometrySnapshot[] | undefined): KeyboardLayout {
  if (preview === undefined) return layout
  return { ...layout, keys: applyGeometryPatch(layout.keys, preview) }
}

/** Phase 9B compatibility alias. */
export const projectMovePreview = projectGeometryPreview
