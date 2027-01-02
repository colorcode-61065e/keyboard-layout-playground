import type { GestureCommitResult } from '../../../core/editor/gesture'
import { geometryAlmostEqual, snapshotGeometry } from '../../../core/editor/history'
import { layoutItems } from '../../../core/model/items'
import type { KeyboardLayout } from '../../../core/model/layout'

export interface NumericResizeValues { readonly width?: number; readonly height?: number }

export function createNumericResizeCommit(layout: KeyboardLayout, keyId: string,
  values: NumericResizeValues): GestureCommitResult {
  const key = layoutItems(layout).find(item => item.id === keyId)
  if (!key) throw new RangeError('Numeric Resize requires an existing Key')
  const before = snapshotGeometry([key])
  const width = values.width ?? key.shape.primary.width
  const height = values.height ?? key.shape.primary.height
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { status: 'cancelled', geometry: before }
  }
  const after = snapshotGeometry([{ ...key, shape: { ...key.shape, primary: { width, height } } }])
  if (geometryAlmostEqual(before[0], after[0])) return { status: 'noop', geometry: before }
  const affectedKeyIds = Object.freeze([keyId])
  const historyEntry = Object.freeze({ targetKeyIds: affectedKeyIds, before, after })
  return { status: 'committed', affectedKeyIds, before, after, patch: after, historyEntry }
}
