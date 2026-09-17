import { setLegendDefaultSize } from './legendOperations'
import type { Key, LegendPosition } from '../../../core/model/layout'
import type { KeyPropertyOperation } from '../../../core/editor/propertyTransaction'
import { almostEqual } from '../../../core/geometry/angle'

export type BulkValue<T> = { kind: 'same'; value: T } | { kind: 'mixed' } | { kind: 'unset' }
  | { kind: 'not-applicable'; reason: string }

/** Presentation only: never replaces or normalizes a Formal raw value. */
export function bulkValue<T>(values: readonly (T | undefined)[], equal: (a: T, b: T) => boolean = Object.is): BulkValue<T> {
  if (!values.length) return { kind: 'not-applicable', reason: 'No selected keys.' }
  const first = values[0]
  if (!values.every(value => value === undefined || first === undefined ? value === first : equal(first, value))) return { kind: 'mixed' }
  return first === undefined ? { kind: 'unset' } : { kind: 'same', value: first }
}
export function bulkLabel<T>(state: BulkValue<T>, format: (value: T) => string = String): string {
  return state.kind === 'same' ? format(state.value) : state.kind === 'mixed' ? 'Mixed'
    : state.kind === 'unset' ? 'Unset' : 'Not applicable'
}
export const bulkGeometryValue = (keys: readonly Key[], field: 'width' | 'height') =>
  bulkValue(keys.map(key => key.shape.primary[field]), almostEqual)

export function bulkColorKind(keys: readonly Key[]): 'standard' | 'jewel' | 'mixed' {
  return keys.every(key => key.keycapStyle.profile === 'JEWEL') ? 'jewel'
    : keys.every(key => key.keycapStyle.profile !== 'JEWEL') ? 'standard' : 'mixed'
}

/** All fields use the existing atomic Property transaction and single-Key operations. */
export function forSelectedKeys(keys: readonly Key[], make: (id: string) => KeyPropertyOperation): KeyPropertyOperation[] {
  return keys.map(key => make(key.id))
}

const SLOT_FIELDS = ['text', 'colors', 'sizes', 'kleHtml'] as const
export const legendSlotHasData = (key: Key, position: LegendPosition) =>
  SLOT_FIELDS.some(field => key.legend[field]?.[position] !== undefined)

export function planLegendMove(keys: readonly Key[], from: LegendPosition, to: LegendPosition): {
  collisionKeyIds: readonly string[]; operations: readonly KeyPropertyOperation[]
} {
  const collisions = from === to ? [] : keys.filter(key => legendSlotHasData(key, from) && legendSlotHasData(key, to)).map(key => key.id)
  if (collisions.length) return { collisionKeyIds: collisions, operations: [] }
  return { collisionKeyIds: [], operations: forSelectedKeys(keys, keyId => ({ keyId, update: key => {
    if (from === to || !legendSlotHasData(key, from)) return key
    const legend = { ...key.legend }
    // Preserve the inert HTML and each raw override together; defaults stay on the Key.
    for (const field of SLOT_FIELDS) {
      const source = key.legend[field]
      if (source?.[from] === undefined) continue
      const moved = { ...source, [to]: source[from] }
      delete moved[from]
      Object.assign(legend, { [field]: moved })
    }
    return { ...key, legend }
  } })) }
}

export function bulkLegendSizeOperations(keys: readonly Key[], value: number): KeyPropertyOperation[] {
  if (!Number.isInteger(value) || value < 1 || value > 9) throw new RangeError('Use an integer from 1 to 9.')
  return forSelectedKeys(keys, id => setLegendDefaultSize(id, value))
}
