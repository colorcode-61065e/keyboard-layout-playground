import type { Point, RectSize, SecondaryRect } from './geometry'
import { mmToU } from '../units/measurement'
import type { Encoder, Key, KeyboardLayout, KeycapStyle, KeyGroup, KeyLegend, KeyTag, LayoutMetadata, StandardKeycapProfile, SwitchMount } from './layout'

export interface DefaultKeyOptions {
  readonly id: string
  readonly position: Point
  readonly primary: RectSize
  readonly secondary?: SecondaryRect
  readonly stepped?: boolean
  readonly profile?: StandardKeycapProfile | 'JEWEL'
  readonly switchMount?: SwitchMount
}

export const NEW_KEY_LEGEND_DEFAULT_SIZE = 5

export function createEmptyLegend(): KeyLegend {
  return { text: {}, colors: {}, sizes: {} }
}

export function createDefaultJewelStyle(): Extract<KeycapStyle, { profile: 'JEWEL' }> {
  return { profile: 'JEWEL', baseColor: '#303034', stoneColor: '#8A63A8' }
}

/** UI creation only, with valid geometry inputs. Never use this to resolve Import omissions. */
export function createDefaultKey(options: DefaultKeyOptions): Key {
  const small = options.primary.width < 1
  const profile = options.profile ?? (small ? 'LAK' : 'DSA')
  return {
    id: options.id, position: { ...options.position }, rotation: 0,
    shape: { primary: { ...options.primary }, stepped: options.stepped ?? false,
      ...(options.secondary ? { secondary: { ...options.secondary } } : {}) },
    keycapStyle: profile === 'JEWEL' ? createDefaultJewelStyle() : { profile, color: '#F5F3ED' },
    switchMount: options.switchMount ?? (small ? 'choc-v2' : 'mx'), legend: { ...createEmptyLegend(), defaultSize: NEW_KEY_LEGEND_DEFAULT_SIZE }, tagIds: [],
  }
}

/** The values a knob has where nothing else is said: in the palette and in TOML alike. */
export const ENCODER_DEFAULTS = Object.freeze({ width: 1, height: 1, diameter: mmToU(15), push: false, color: '#C9CCD1' })

export function createDefaultEncoder(options: { readonly id: string; readonly position: Point; readonly primary?: RectSize }): Encoder {
  const { width, height, diameter, push, color } = ENCODER_DEFAULTS
  return { kind: 'encoder', id: options.id, position: { ...options.position }, rotation: 0,
    shape: { primary: options.primary ? { ...options.primary } : { width, height }, stepped: false },
    circle: { diameter }, push, color, tagIds: [] }
}

/** Empty UI document; metadata is explicit and runtime selection/history is not persisted. */
export function createDefaultLayout(metadata: LayoutMetadata): KeyboardLayout {
  return {
    version: 1, metadata: { ...metadata }, appearance: { backgroundColor: '#E8E8E8' },
    editor: { gridSpacing: { x: 0.25, y: 0.25 }, measurementUnit: 'u', snapMode: 'grid', showGrid: true, showGroups: true, groupOpacity: 0.25 },
    keys: [], parts: [], groups: [], tags: [],
  }
}

export function createDefaultGroup(id: string, name: string): KeyGroup {
  return { id, name, color: '#C9B5DD' }
}

export function createDefaultTag(id: string, name: string): KeyTag {
  return { id, name, color: '#FFFFFF' }
}
