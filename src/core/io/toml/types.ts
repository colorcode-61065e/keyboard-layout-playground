import type { MeasurementUnit } from '../../units/measurement'
import type { SpacingLiteral } from './measurement'
import type { KeyboardLayout, KeycapStyle, LegendPosition, SnapMode, SwitchMount, TomlRunDirection } from '../../model/layout'
import type { DiagnosticMetadata } from '../../diagnostic'

export interface TomlImportIssue extends DiagnosticMetadata {
  severity: 'parse-error' | 'error' | 'warning' | 'info'
  code: string
  path: string
  message: string
  entityId?: string
  line?: number
  column?: number
}
export type TomlImportResult =
  | { ok: true; layout: KeyboardLayout; issues: readonly TomlImportIssue[] }
  | { ok: false; issues: readonly TomlImportIssue[] }

// Format-only types, created only after strict validation of the parser output.
export type Pair = [number, number]
export type RawLegendPosition = 'top_left' | 'top_center' | 'top_right' | 'center_left' | 'center' | 'center_right' | 'bottom_left' | 'bottom_center' | 'bottom_right' | 'front_left' | 'front_center' | 'front_right'
export type RawPositions<T> = Partial<Record<RawLegendPosition, T>>
export type Positions<T> = Partial<Record<LegendPosition, T>>
export interface RawKle {
  nub?: boolean
  ghost?: boolean
  decal?: boolean
  switch_brand?: string
  switch_type?: string
  legend_html?: RawPositions<string>
}
export interface RawCommon {
  legend?: string | RawPositions<string>
  legend_color?: string
  legend_size?: number
  legend_colors?: RawPositions<string>
  legend_sizes?: RawPositions<number>
  size?: Pair
  secondary?: { offset: Pair; size: Pair }
  stepped?: boolean
  profile?: KeycapStyle['profile']
  profile_row?: number
  color?: string
  base_color?: string
  stone_color?: string
  switch_mount?: SwitchMount
  group?: string
  tags?: string[]
}
export interface RawKey extends RawCommon {
  id?: string
  position?: Pair
  rotation?: number
  offset?: Pair
  rotation_offset?: number
  kle?: RawKle
}
export interface RawRun extends RawCommon {
  start: Pair
  direction?: TomlRunDirection | 'x' | '-x' | 'y' | '-y'
  pitch?: number | string
  rotation?: number
  rotation_origin?: 'start' | 'start-right' | Pair
  keys: (string | RawKey)[]
}
interface RawPart {
  id?: string
  position: Pair
  size?: Pair | [string, string]
  rotation?: number
  group?: string
  tags?: string[]
}
export interface RawEncoder extends RawPart { diameter?: number | string; push?: boolean; color?: string }
export interface RawTrackball extends RawPart { diameter?: number | string; ball_offset?: Pair | [string, string]; color?: string; base_color?: string }
export interface RawBoard extends RawPart { label?: string }
export interface RawEntity { id?: string; name?: string; color?: string }
export interface RawDocument {
  version: 1
  metadata?: { name?: string; author?: string; description?: string }
  appearance?: { background_color?: string }
  editor?: { grid_spacing?: SpacingLiteral; measurement_unit?: MeasurementUnit; snap_mode?: SnapMode; show_grid?: boolean; show_groups?: boolean; group_opacity?: number }
  defaults?: { key?: RawCommon & { rotation?: number }; group?: { color?: string }; tag?: { color?: string } }
  group?: RawEntity[]
  tag?: RawEntity[]
  run?: RawRun[]
  key?: RawKey[]
  encoder?: RawEncoder[]
  trackball?: RawTrackball[]
  board?: RawBoard[]
  kle?: { background?: string; radii?: string }
}
