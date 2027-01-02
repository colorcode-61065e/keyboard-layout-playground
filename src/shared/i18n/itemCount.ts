import type { TFunction } from 'i18next'
import type { KeyboardLayout } from '../../core/model/layout'

/** "2 keys", "1 part", or both. Without parts it is the number of keys, 0 included. */
export function itemCountText(t: TFunction, keys: number, parts: number): string {
  if (parts === 0) return t('common.keyCount', { count: keys })
  const partCount = t('common.partCount', { count: parts })
  return keys === 0 ? partCount : t('common.keysAndParts', { keys: t('common.keyCount', { count: keys }), parts: partCount })
}

/** How many of the selected or belonging items are parts. */
export function countParts(layout: KeyboardLayout, ids: readonly string[]): number {
  const wanted = new Set(ids)
  return layout.parts.filter(part => wanted.has(part.id)).length
}

export function itemIdsText(t: TFunction, layout: KeyboardLayout, ids: readonly string[]): string {
  const parts = countParts(layout, ids)
  return itemCountText(t, ids.length - parts, parts)
}
