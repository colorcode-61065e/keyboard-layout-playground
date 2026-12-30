import { assertGridSpacing, snapAxisAlignedCorners } from '../../../core/geometry/snap'
import type { Point } from '../../../core/model/geometry'
import type { EditorSettings } from '../../../core/model/layout'
import { isKeySet, placementSize } from '../palette/keySets'
import type { PlacementItem } from '../palette/keySets'
import type { KeyPalettePreset } from '../palette/presets'

export interface PlacementSnapshot {
  readonly preset: PlacementItem
  readonly snapMode: EditorSettings['snapMode']
  readonly gridSpacing: EditorSettings['gridSpacing']
}

/** Preset and actual Formal spacing are fixed for one placement session. */
export function createPlacementSnapshot(preset: KeyPalettePreset, settings: EditorSettings): PlacementSnapshot & { readonly preset: KeyPalettePreset }
export function createPlacementSnapshot(preset: PlacementItem, settings: EditorSettings): PlacementSnapshot
export function createPlacementSnapshot(preset: PlacementItem, settings: EditorSettings): PlacementSnapshot {
  // A set is built anew for every change and never written to.
  return { preset: isKeySet(preset) ? preset : { ...preset, shape: { ...preset.shape, primary: { ...preset.shape.primary },
    ...(preset.shape.secondary ? { secondary: { ...preset.shape.secondary } } : {}) } },
  snapMode: settings.snapMode, gridSpacing: { ...settings.gridSpacing } }
}

export interface PlacementCandidate {
  readonly position: Point
  /** The corner of the new key, or of the rectangle around the new set, that is on the grid (World). Absent in `free` mode. */
  readonly snappedCorner?: Point
}

/** Pointer tracks the center of the Primary, or of the whole set; both inputs snap the nearest of its four corners. */
export function placementCandidate(snapshot: PlacementSnapshot, pointerWorld: Point): PlacementCandidate | undefined {
  const size = placementSize(snapshot.preset)
  if (![pointerWorld.x, pointerWorld.y, size.width, size.height].every(Number.isFinite)
    || size.width <= 0 || size.height <= 0) return undefined
  const raw = { x: pointerWorld.x - size.width / 2, y: pointerWorld.y - size.height / 2 }
  if (![raw.x, raw.y].every(Number.isFinite)) return undefined
  try {
    assertGridSpacing(snapshot.gridSpacing)
    if (snapshot.snapMode === 'free') return { position: raw }
    // Measured from a rectangle at the World origin, so the translation is the position itself.
    const { translation, corner } = snapAxisAlignedCorners(
      { minX: 0, minY: 0, maxX: size.width, maxY: size.height }, raw, snapshot.gridSpacing)
    return { position: translation, snappedCorner: corner }
  } catch { return undefined }
}
