import type { PartKind } from './layout'

export type EntityKind = 'key' | 'group' | 'tag' | PartKind

/** Normal editing: maximum canonical positive suffix + 1, not Import gap-filling. */
export function nextEntityId(existingIds: readonly string[], kind: EntityKind): string {
  const pattern = new RegExp(`^${kind}-([1-9][0-9]*)$`)
  let maximum = 0n
  for (const id of existingIds) {
    const match = pattern.exec(id)
    // JS $ can match before a final newline; require the entire ID as well.
    if (match === null || match[0] !== id) continue
    const suffix = BigInt(match[1])
    if (suffix > maximum) maximum = suffix
  }
  return `${kind}-${maximum + 1n}`
}
