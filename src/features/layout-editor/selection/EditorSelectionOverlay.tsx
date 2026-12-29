import type { SelectionState } from '../../../core/editor/selectionState'
import type { KeyboardLayout } from '../../../core/model/layout'
import type { GroupVisual } from '../../../core/rendering/types'
import { silhouettePath } from '../rendering/silhouettePath'
import type { HoverTarget } from './interactions'
import { computeEditorOverlayVisual } from './selectionVisual'

export function EditorSelectionOverlay({ layout, groups, selection, hover, pixelsPerU, anchorKeyId }: {
  layout: KeyboardLayout
  groups: readonly GroupVisual[]
  selection: SelectionState
  hover: HoverTarget
  pixelsPerU: number
  /** The key whose corner snaps, while a move is in grid mode. */
  anchorKeyId?: string
}) {
  const visual = computeEditorOverlayVisual(layout, groups, selection, hover, pixelsPerU, anchorKeyId)
  return <g data-layer="editor-selection-overlay" pointerEvents="none">
    {visual.groupHover && <rect data-overlay-group-hover={visual.groupHover.group.groupId}
      x={visual.groupHover.group.bounds.x} y={visual.groupHover.group.bounds.y}
      width={visual.groupHover.group.bounds.width} height={visual.groupHover.group.bounds.height}
      rx={visual.groupHover.group.bounds.radius} ry={visual.groupHover.group.bounds.radius}
      fill="none" stroke={visual.groupHover.color} strokeWidth={visual.groupHover.strokeWidth}
      strokeOpacity={visual.groupHover.opacity} />}
    <g data-layer="editor-key-outlines">{visual.keyOutlines.map(outline => <g key={outline.keyId}
      data-overlay-key-id={outline.keyId} data-overlay-state={outline.mode}
      transform={'translate(' + outline.position.x + ' ' + outline.position.y + ') rotate(' + outline.rotation + ')'}>
      <path d={silhouettePath(outline.silhouette)} fill="none" stroke={outline.color}
        strokeWidth={outline.strokeWidth} strokeOpacity={outline.opacity} strokeLinejoin="round" />
    </g>)}</g>
    {visual.selectionBounds && <rect data-overlay-selection-bounds=""
      x={visual.selectionBounds.x} y={visual.selectionBounds.y}
      width={visual.selectionBounds.width} height={visual.selectionBounds.height}
      fill="none" stroke={visual.selectionBounds.color} strokeWidth={visual.selectionBounds.strokeWidth}
      strokeDasharray={visual.selectionBounds.dash.join(' ')} strokeOpacity={visual.selectionBounds.opacity} />}
    {visual.anchorOutline && <path data-overlay-anchor-key-id={visual.anchorOutline.keyId}
      transform={'translate(' + visual.anchorOutline.position.x + ' ' + visual.anchorOutline.position.y + ') rotate(' + visual.anchorOutline.rotation + ')'}
      d={silhouettePath(visual.anchorOutline.silhouette)} fill="none" stroke={visual.anchorOutline.color}
      strokeWidth={visual.anchorOutline.strokeWidth} strokeOpacity={visual.anchorOutline.opacity} strokeLinejoin="round" />}
  </g>
}
