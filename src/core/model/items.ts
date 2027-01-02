import type { Key, KeyboardLayout, LayoutPart, PartKind } from './layout'

/** Whatever can be placed, selected and moved: a key, or a part that is not a key. */
export type LayoutItem = Key | LayoutPart

/** Whether a part is drawn, and hit, under the keys or over them. */
export type PartLayer = 'below-keys' | 'above-keys'
export const PART_LAYERS: Readonly<Record<PartKind, PartLayer>> = { encoder: 'above-keys' }

export function isPart(item: LayoutItem): item is LayoutPart {
  return 'kind' in item
}
export function isKey(item: LayoutItem): item is Key {
  return !isPart(item)
}

/**
 * The one list of keys and parts, from back to front. Everything that selects, moves, draws or measures
 * "what is on the layout" reads it; only what is about keys alone (counts, runs, keycaps, legends) reads `layout.keys`.
 */
export function layoutItems(layout: Pick<KeyboardLayout, 'keys' | 'parts'>, layers = PART_LAYERS): readonly LayoutItem[] {
  if (layout.parts.length === 0) return layout.keys
  const on = (layer: PartLayer) => layout.parts.filter(part => layers[part.kind] === layer)
  return [...on('below-keys'), ...layout.keys, ...on('above-keys')]
}

/** Changes items in place, each in its own array and order; `undefined` removes one. */
export function mapLayoutItems(layout: KeyboardLayout, update: <T extends LayoutItem>(item: T) => T | undefined): KeyboardLayout {
  const each = <T extends LayoutItem>(items: readonly T[]) => items.flatMap(item => update(item) ?? [])
  return { ...layout, keys: each(layout.keys), parts: each(layout.parts) }
}
