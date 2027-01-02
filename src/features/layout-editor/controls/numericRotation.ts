import type { GestureCommitResult } from '../../../core/editor/gesture'
import { geometryAlmostEqual, snapshotGeometry } from '../../../core/editor/history'
import type { Anchor } from '../../../core/geometry/rect'
import { rotateKeyAroundAnchor, rotateSelectionAroundAnchor } from '../../../core/geometry/rotation'
import { layoutItems } from '../../../core/model/items'
import type { KeyboardLayout } from '../../../core/model/layout'

export type NumericRotationMode = 'rotate-individual' | 'rotate-selection'

export const NUMERIC_ROTATION_MIN = -360
export const NUMERIC_ROTATION_MAX = 360

export function parseNumericRotationInput(value: string): number | undefined {
  if (value.trim() === '') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= NUMERIC_ROTATION_MIN && parsed <= NUMERIC_ROTATION_MAX
    ? parsed : undefined
}

/** Creates one relative, pivot-based rotation transaction from the current Formal Geometry. */
export function createNumericRotationCommit(
  layout: KeyboardLayout,
  targetKeyIds: readonly string[],
  mode: NumericRotationMode,
  anchor: Anchor,
  deltaDegrees: number,
): GestureCommitResult {
  const requested = new Set(targetKeyIds)
  if (requested.size === 0 || requested.size !== targetKeyIds.length) {
    throw new RangeError('Numeric Rotation requires unique target Key IDs')
  }
  const targetKeys = layoutItems(layout).filter(key => requested.has(key.id))
  if (targetKeys.length !== requested.size) throw new RangeError('Numeric Rotation requires existing target Key IDs')
  const before = snapshotGeometry(targetKeys)
  if (!Number.isFinite(deltaDegrees)
    || deltaDegrees < NUMERIC_ROTATION_MIN || deltaDegrees > NUMERIC_ROTATION_MAX) {
    return { status: 'cancelled', geometry: before }
  }
  const rotated = mode === 'rotate-individual'
    ? before.map(key => rotateKeyAroundAnchor(key, anchor, deltaDegrees))
    : rotateSelectionAroundAnchor(before, anchor, deltaDegrees)!
  const after = snapshotGeometry(rotated)
  if (before.every((key, index) => geometryAlmostEqual(key, after[index]))) {
    return { status: 'noop', geometry: before }
  }
  const affectedKeyIds = Object.freeze(targetKeys.map(key => key.id))
  const historyEntry = Object.freeze({ targetKeyIds: affectedKeyIds, before, after })
  return { status: 'committed', affectedKeyIds, before, after, patch: after, historyEntry }
}
