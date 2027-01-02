import { hitTestWorldItem } from '../geometry/keyShape'
import { keyWorldBounds } from '../geometry/selection'
import type { KeyGeometrySnapshot } from '../geometry/selection'
import { containsPoint } from '../geometry/rect'
import type { Point } from '../model/geometry'
import type { PartRegion } from '../model/items'

export type EditorHitTarget =
  | { readonly type: 'key'; readonly keyId: string }
  | { readonly type: 'group'; readonly groupId: string }
  | { readonly type: 'background' }

export interface GroupUiHitArea {
  readonly groupId: string
  readonly bounds: { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
}

/** What is hit: all of it, or only the region of a part that is in this place of the order. */
type HitItem = KeyGeometrySnapshot & { readonly region?: PartRegion }

/** World AABB broad phase followed by the Formal Primary/Secondary local-shape test. */
export function hitTestKey(key: HitItem, world: Point): boolean {
  return containsPoint(keyWorldBounds(key), world)
    && hitTestWorldItem(key, world, key.position, key.rotation, key.region)
}

/** Mirrors Artwork ordering, given `layoutHitOrder`: later items and later Group visuals are frontmost. */
export function hitTestEditor(
  keys: readonly HitItem[],
  groupAreas: readonly GroupUiHitArea[],
  world: Point,
): EditorHitTarget {
  for (let index = keys.length - 1; index >= 0; index--) {
    const key = keys[index]
    if (hitTestKey(key, world)) return { type: 'key', keyId: key.id }
  }
  for (let index = groupAreas.length - 1; index >= 0; index--) {
    const group = groupAreas[index]
    if (containsPoint({
      minX: group.bounds.x,
      minY: group.bounds.y,
      maxX: group.bounds.x + group.bounds.width,
      maxY: group.bounds.y + group.bounds.height,
    }, world)) return { type: 'group', groupId: group.groupId }
  }
  return { type: 'background' }
}
