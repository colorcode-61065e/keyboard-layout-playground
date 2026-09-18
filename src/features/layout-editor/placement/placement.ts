import { assertGridSpacing, snapPoint } from '../../../core/geometry/snap'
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

/** Pointer tracks Primary center; both placement inputs snap only its Local origin. */
export function placementPosition(snapshot: PlacementSnapshot, pointerWorld: Point): Point | undefined {
  const primary = snapshot.preset.shape.primary
  if (![pointerWorld.x, pointerWorld.y, primary.width, primary.height].every(Number.isFinite)
    || primary.width <= 0 || primary.height <= 0) return undefined
  const raw = { x: pointerWorld.x - primary.width / 2, y: pointerWorld.y - primary.height / 2 }
  if (![raw.x, raw.y].every(Number.isFinite)) return undefined
  try {
    assertGridSpacing(snapshot.gridSpacing)
    return snapshot.snapMode === 'free' ? raw : snapPoint(raw, snapshot.gridSpacing)
  } catch { return undefined }
}
