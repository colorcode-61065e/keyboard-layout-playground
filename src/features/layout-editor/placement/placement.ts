import { assertGridSpacing, snapAxisAlignedCorners } from '../../../core/geometry/snap'
import type { Point } from '../../../core/model/geometry'
import type { EditorSettings } from '../../../core/model/layout'
import type { KeyPalettePreset } from '../palette/presets'

export interface PlacementSnapshot {
  readonly preset: KeyPalettePreset
  readonly snapMode: EditorSettings['snapMode']
  readonly gridSpacing: EditorSettings['gridSpacing']
}

/** Preset and actual Formal spacing are fixed for one placement session. */
export function createPlacementSnapshot(preset: KeyPalettePreset, settings: EditorSettings): PlacementSnapshot {
  return { preset: { ...preset, shape: { ...preset.shape, primary: { ...preset.shape.primary },
    ...(preset.shape.secondary ? { secondary: { ...preset.shape.secondary } } : {}) } },
  snapMode: settings.snapMode, gridSpacing: { ...settings.gridSpacing } }
}

export interface PlacementCandidate {
  readonly position: Point
  /** The new key's corner that is on the grid (World). Absent in `free` mode. */
  readonly snappedCorner?: Point
}

/** Pointer tracks Primary center; both placement inputs snap the nearest of the Primary's four corners. */
export function placementCandidate(snapshot: PlacementSnapshot, pointerWorld: Point): PlacementCandidate | undefined {
  const primary = snapshot.preset.shape.primary
  if (![pointerWorld.x, pointerWorld.y, primary.width, primary.height].every(Number.isFinite)
    || primary.width <= 0 || primary.height <= 0) return undefined
  const raw = { x: pointerWorld.x - primary.width / 2, y: pointerWorld.y - primary.height / 2 }
  if (![raw.x, raw.y].every(Number.isFinite)) return undefined
  try {
    assertGridSpacing(snapshot.gridSpacing)
    if (snapshot.snapMode === 'free') return { position: raw }
    // Measured from a key at the World origin, so the translation is the position itself.
    const { translation, corner } = snapAxisAlignedCorners(
      { minX: 0, minY: 0, maxX: primary.width, maxY: primary.height }, raw, snapshot.gridSpacing)
    return { position: translation, snappedCorner: corner }
  } catch { return undefined }
}
