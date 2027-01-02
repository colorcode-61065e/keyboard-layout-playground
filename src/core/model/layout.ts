import type { GridSpacing, MeasurementUnit } from '../units/measurement'
export type { GridSpacing, MeasurementUnit } from '../units/measurement'
import type { Circle, Point } from './geometry'
import type { KeyGeometrySnapshot } from '../geometry/selection'
import type { SnapMode } from '../geometry/snap'
export type { SnapMode } from '../geometry/snap'

export interface KeyboardLayout {
  version: 1
  metadata: LayoutMetadata
  appearance: LayoutAppearance
  editor: EditorSettings
  keys: Key[]
  /** What is placed like a key but is not one. Keys and parts share one set of IDs. */
  parts: LayoutPart[]
  groups: KeyGroup[]
  tags: KeyTag[]
  kleSemantic?: KLELayoutSemanticData
  kleRoundTrip?: KLELayoutRoundTripData
  tomlRunHints?: TomlRunHint[]
}

export interface LayoutMetadata {
  name: string
  author?: string
  description?: string
}

export interface LayoutAppearance {
  backgroundColor: string
}

/** Full model attributes extend the existing geometry contract, without runtime state. */
export interface Key extends KeyGeometrySnapshot {
  keycapStyle: KeycapStyle
  legend: KeyLegend
  switchMount?: SwitchMount
  groupId?: string
  tagIds: string[]
  kleSemantic?: KLEKeySemanticData
  kleRoundTrip?: KLEKeyRoundTripData
}

/** What every part has: its footprint is `shape.primary`, placed and rotated as a key is. */
interface PartBase extends KeyGeometrySnapshot {
  groupId?: string
  tagIds: string[]
}

/** A knob (rotary encoder), drawn as a circle in the middle of its footprint. */
export interface Encoder extends PartBase {
  kind: 'encoder'
  circle: Circle
  push: boolean
  color: string
}

export type LayoutPart = Encoder
export type PartKind = LayoutPart['kind']

export type StandardKeycapProfile = 'SA' | 'DSA' | 'DCS' | 'OEM' | 'CHICKLET' | 'FLAT' | 'DOYS' | 'LAK' | 'LCK'

export type KeycapStyle =
  | { profile: StandardKeycapProfile; profileRow?: number; color: string; baseColor?: never; stoneColor?: never }
  | { profile: 'JEWEL'; profileRow?: number; baseColor: string; stoneColor: string; color?: never }

export type SwitchMount = 'mx' | 'choc-v1' | 'choc-v2' | 'alps' | 'other'

/** Spec order (including front legends); also used for deterministic field traversal. */
export const LEGEND_POSITIONS = [
  'top-left', 'top-center', 'top-right', 'center-left', 'center', 'center-right',
  'bottom-left', 'bottom-center', 'bottom-right', 'front-left', 'front-center', 'front-right',
] as const
export type LegendPosition = typeof LEGEND_POSITIONS[number]

export interface KeyLegend {
  text: Partial<Record<LegendPosition, string>>
  defaultColor?: string
  defaultSize?: number
  colors: Partial<Record<LegendPosition, string>>
  sizes: Partial<Record<LegendPosition, number>>
  kleHtml?: Partial<Record<LegendPosition, string>>
}

export interface KeyGroup {
  id: string
  name: string
  color: string
}

export interface KeyTag {
  id: string
  name: string
  color: string
}

export interface EditorSettings {
  gridSpacing: GridSpacing
  measurementUnit: MeasurementUnit
  snapMode: SnapMode
  showGrid: boolean
  showGroups: boolean
  groupOpacity: number
}

export interface KLEKeySemanticData {
  nub?: boolean
  ghost?: boolean
  decal?: boolean
  switchBrand?: string
  switchType?: string
}

export interface KLELayoutSemanticData {
  background?: string
  radii?: string
}

export interface KLEKeyRoundTripData {
  originalPosition?: Point
  originalRotation?: { x: number; y: number; angle: number }
}

export interface KLELayoutRoundTripData {
  originalRows?: unknown
}

export type TomlRunDirection = 'row' | '-row' | 'column' | '-column'
export interface TomlRunHint {
  keyIds: string[]
  direction: TomlRunDirection
  sourceOrder: number
  pitchUnit?: MeasurementUnit
}
