import type { Key, KeyboardLayout, LayoutPart, PartKind } from './layout'

/** Whatever can be placed, selected and moved: a key, or a part that is not a key. */
export type LayoutItem = Key | LayoutPart

/** Whether a part is drawn, and hit, under the keys or over them. */
export type PartLayer = 'below-keys' | 'above-keys'
/** Its footprint, its circle, or both of them. */
export type PartRegion = 'all' | 'footprint' | 'circle'
/** What of each part is in which layer. One part can be in both: the keys stand on the base of a trackball, and below its ball. */
export const PART_LAYERS: Readonly<Record<PartKind, Readonly<Partial<Record<PartLayer, PartRegion>>>>> = {
  encoder: { 'above-keys': 'all' },
  trackball: { 'below-keys': 'footprint', 'above-keys': 'circle' },
  board: { 'below-keys': 'footprint' },
}

export function isPart(item: LayoutItem): item is LayoutPart {
  return 'kind' in item
}
export function isKey(item: LayoutItem): item is Key {
  return !isPart(item)
}

/**
 * The one list of keys and parts, each once, from back to front by the lowest layer it is in. Everything that selects,
 * moves or measures "what is on the layout" reads it; only what is about keys alone (counts, runs, keycaps, legends)
 * reads `layout.keys`.
 */
export function layoutItems(layout: Pick<KeyboardLayout, 'keys' | 'parts'>): readonly LayoutItem[] {
  if (layout.parts.length === 0) return layout.keys
  const below = (part: LayoutPart) => PART_LAYERS[part.kind]['below-keys'] !== undefined
  return [...layout.parts.filter(below), ...layout.keys, ...layout.parts.filter(part => !below(part))]
}

/** What lies over what, from back to front, for a click: a part in two layers is here twice, each time with its region there. */
export function layoutHitOrder(layout: Pick<KeyboardLayout, 'keys' | 'parts'>): readonly (LayoutItem & { readonly region?: PartRegion })[] {
  if (layout.parts.length === 0) return layout.keys
  const on = (layer: PartLayer) => layout.parts.flatMap(part => {
    const region = PART_LAYERS[part.kind][layer]
    return region === undefined ? [] : [{ ...part, region }]
  })
  return [...on('below-keys'), ...layout.keys, ...on('above-keys')]
}

/** Changes items in place, each in its own array and order; `undefined` removes one. */
export function mapLayoutItems(layout: KeyboardLayout, update: <T extends LayoutItem>(item: T) => T | undefined): KeyboardLayout {
  const each = <T extends LayoutItem>(items: readonly T[]) => items.flatMap(item => update(item) ?? [])
  return { ...layout, keys: each(layout.keys), parts: each(layout.parts) }
}
