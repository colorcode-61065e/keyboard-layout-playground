import type { KeyGeometrySnapshot } from '../geometry/selection'
import type { Bounds } from '../geometry/rect'
import { marqueeHitKeys } from '../geometry/marquee'
import { selectKeys } from './selectionState'
import type { SelectionState } from './selectionState'

/** Every preview derives from the gesture-start Selection, never the previous hit set. */
export function selectMarquee(keys: readonly KeyGeometrySnapshot[], before: SelectionState,
  bounds: Bounds, shift: boolean): SelectionState {
  const hits = marqueeHitKeys(keys, bounds)
  if (shift && hits.length === 0) return before
  return selectKeys(keys, shift ? [...before.selectedKeyIds, ...hits] : hits)
}
