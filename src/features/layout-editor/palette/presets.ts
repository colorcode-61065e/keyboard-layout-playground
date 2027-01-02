import { createDefaultKey, createDefaultPart } from '../../../core/model/defaults'
import { PART_KINDS } from '../../../core/model/layout'
import type { KeyShape, Point } from '../../../core/model/geometry'
import type { Key, PartKind } from '../../../core/model/layout'

/** UI-only metadata. Pitch labels are not part of the Formal Key model. */
export interface KeyPalettePreset {
  readonly id: string
  readonly label: string
  readonly shape: KeyShape
}

/**
 * 17mm in u, as 17.0002mm. Not mmToU(17), which never ends: rounded to the six decimals of TOML, the keys no longer
 * stand at even steps and no [[run]] is written. This value and its quarter, the grid of the templates, are exact there.
 */
export const KEY_PITCH_17MM = .8924

export const KEY_PALETTE_PRESETS: readonly KeyPalettePreset[] = [
  { id: '1u', label: '1.00u', shape: { primary: { width: 1, height: 1 }, stepped: false } },
  { id: '16mm-square', label: '0.84u (16mm)', shape: { primary: { width: .84, height: .84 }, stepped: false } },
  { id: '17mm-square', label: '0.89u (17mm)', shape: { primary: { width: KEY_PITCH_17MM, height: KEY_PITCH_17MM }, stepped: false } },
  { id: '1.25u', label: '1.25u', shape: { primary: { width: 1.25, height: 1 }, stepped: false } },
  { id: '1.5u', label: '1.50u', shape: { primary: { width: 1.5, height: 1 }, stepped: false } },
  { id: '1.75u', label: '1.75u', shape: { primary: { width: 1.75, height: 1 }, stepped: false } },
  { id: '2u', label: '2.00u', shape: { primary: { width: 2, height: 1 }, stepped: false } },
  { id: '2.25u', label: '2.25u', shape: { primary: { width: 2.25, height: 1 }, stepped: false } },
  { id: '2.75u', label: '2.75u', shape: { primary: { width: 2.75, height: 1 }, stepped: false } },
  { id: '6.25u', label: '6.25u', shape: { primary: { width: 6.25, height: 1 }, stepped: false } },
  { id: '7u', label: '7.00u', shape: { primary: { width: 7, height: 1 }, stepped: false } },
  { id: 'iso-enter', label: 'ISO Enter', shape: { primary: { width: 1.25, height: 2 },
    secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }, stepped: false } },
]

/** A part that is not a key. Its name is a text of the interface, under `palette.parts`. */
export interface PartPalettePreset {
  readonly id: PartKind
  readonly part: PartKind
  readonly shape: KeyShape
}
export const PART_PALETTE_PRESETS: readonly PartPalettePreset[] = PART_KINDS.map(part =>
  ({ id: part, part, shape: createDefaultPart(part, { id: part, position: { x: 0, y: 0 } }).shape }))

/** Creates a Palette Key through the shared UI factory so defaults have one owner. */
export function createKeyFromPalettePreset(preset: KeyPalettePreset, id: string, position: Point): Key {
  return createDefaultKey({ id, position, primary: preset.shape.primary,
    ...(preset.shape.secondary ? { secondary: preset.shape.secondary } : {}), stepped: preset.shape.stepped })
}
