import { hitTestWorldItem } from '../geometry/keyShape'
import { keyWorldBounds } from '../geometry/selection'
import type { KeyGeometrySnapshot } from '../geometry/selection'
import { containsPoint } from '../geometry/rect'
import type { Point } from '../model/geometry'

export type EditorHitTarget =
  | { readonly type: 'key'; readonly keyId: string }
  | { readonly type: 'group'; readonly groupId: string }
  | { readonly type: 'background' }

export interface GroupUiHitArea {
  readonly groupId: string
  readonly bounds: { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
}

/** World AABB broad phase followed by the Formal Primary/Secondary local-shape test. */
export function hitTestKey(key: KeyGeometrySnapshot, world: Point): boolean {
  return containsPoint(keyWorldBounds(key), world)
    && hitTestWorldItem(key, world, key.position, key.rotation)
}

/** Mirrors Artwork ordering, given `layoutItems`: later items and later Group visuals are frontmost. */
export function hitTestEditor(
  keys: readonly KeyGeometrySnapshot[],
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
