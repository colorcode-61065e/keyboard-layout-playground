import type { Point } from '../../../core/model/geometry'
import { DEFAULT_EDITOR_CONTROL_TOKENS as T } from '../controls/tokens'
import { computeSnapCornerVisual } from './selectionVisual'

/** Draw above the resize handles, which sit on the same corners. */
export function SnapCornerMarker({ corner, pixelsPerU }: { corner?: Point; pixelsPerU: number }) {
  if (!corner) return null
  const visual = computeSnapCornerVisual(corner, pixelsPerU)
  return <circle data-overlay-snap-corner="" pointerEvents="none" cx={visual.center.x} cy={visual.center.y}
    r={visual.radius} fill={T.snapMarkerColor} stroke={T.snapMarkerBorderColor} strokeWidth={visual.strokeWidth} />
}
