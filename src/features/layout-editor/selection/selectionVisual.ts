import { computeSelectionBounds } from '../../../core/geometry/selection'
import type { Point } from '../../../core/model/geometry'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { KeyboardLayout } from '../../../core/model/layout'
import { computeSilhouette } from '../../../core/rendering/silhouette'
import type { GroupVisual, KeySilhouette } from '../../../core/rendering/types'
import { DEFAULT_EDITOR_CONTROL_TOKENS as CONTROL_TOKENS } from '../controls/tokens'
import type { HoverTarget } from './interactions'

export interface EditorOverlayTokens {
  readonly hover: { readonly color: string; readonly widthPx: number; readonly opacity: number }
  readonly selection: { readonly color: string; readonly widthPx: number; readonly opacity: number }
  readonly active: { readonly color: string; readonly widthPx: number; readonly opacity: number }
  /** The key whose corner snaps while a move is in grid mode. */
  readonly anchor: { readonly color: string; readonly widthPx: number; readonly opacity: number }
  readonly bounds: { readonly color: string; readonly widthPx: number; readonly dashPx: readonly number[]; readonly opacity: number }
}

export const DEFAULT_EDITOR_OVERLAY_TOKENS: EditorOverlayTokens = Object.freeze({
  hover: Object.freeze({ color: 'var(--ij-color-text-subtle)', widthPx: 1.5, opacity: 0.85 }),
  selection: Object.freeze({ color: 'var(--ij-color-accent)', widthPx: 2, opacity: 1 }),
  active: Object.freeze({ color: 'var(--ij-color-accent)', widthPx: 3, opacity: 1 }),
  anchor: Object.freeze({ color: 'var(--ij-color-selection)', widthPx: 3, opacity: 1 }),
  bounds: Object.freeze({ color: 'var(--ij-color-accent)', widthPx: 1, dashPx: Object.freeze([5, 4]), opacity: 1 }),
})

export type KeyOutlineMode = 'hover' | 'selected' | 'active'
export interface KeyOutlineVisual {
  readonly keyId: string
  readonly position: { readonly x: number; readonly y: number }
  readonly rotation: number
  readonly mode: KeyOutlineMode
  readonly silhouette: KeySilhouette
  readonly color: string
  readonly strokeWidth: number
  readonly opacity: number
}
export interface EditorOverlayVisual {
  readonly keyOutlines: readonly KeyOutlineVisual[]
  /** Drawn over the key's own outline, which stays as it is. */
  readonly anchorOutline?: Omit<KeyOutlineVisual, 'mode'>
  readonly groupHover?: { readonly group: GroupVisual; readonly color: string; readonly strokeWidth: number; readonly opacity: number }
  readonly selectionBounds?: { readonly x: number; readonly y: number; readonly width: number; readonly height: number;
    readonly color: string; readonly strokeWidth: number; readonly dash: readonly number[]; readonly opacity: number }
}

export interface SnapCornerVisual {
  readonly center: Point
  readonly radius: number
  readonly strokeWidth: number
}

/** Mark on the corner that is on the grid, the same size on screen at any zoom. The stroke is centred on the radius. */
export function computeSnapCornerVisual(corner: Point, pixelsPerU: number): SnapCornerVisual {
  const { snapMarkerSizePx, snapMarkerBorderWidthPx } = CONTROL_TOKENS
  return { center: corner, radius: (snapMarkerSizePx + snapMarkerBorderWidthPx) / 2 / pixelsPerU,
    strokeWidth: snapMarkerBorderWidthPx / pixelsPerU }
}

/** Pure Editor visual calculation; zero inset/radius preserves the Formal shape union exactly. */
export function computeEditorOverlayVisual(
  layout: KeyboardLayout,
  groups: readonly GroupVisual[],
  selection: SelectionState,
  hover: HoverTarget,
  pixelsPerU: number,
  anchorKeyId?: string,
  tokens: EditorOverlayTokens = DEFAULT_EDITOR_OVERLAY_TOKENS,
): EditorOverlayVisual {
  const selected = new Set(selection.selectedKeyIds)
  const keyOutlines = layout.keys.flatMap(key => {
    let mode: KeyOutlineMode | undefined
    if (key.id === selection.activeKeyId) mode = 'active'
    else if (selected.has(key.id)) mode = 'selected'
    else if (hover?.type === 'key' && hover.keyId === key.id) mode = 'hover'
    if (!mode) return []
    const token = mode === 'hover' ? tokens.hover : mode === 'selected' ? tokens.selection : tokens.active
    return [{ keyId: key.id, position: key.position, rotation: key.rotation, mode,
      silhouette: computeSilhouette(key.shape, 0, 0, 0), color: token.color,
      strokeWidth: token.widthPx / pixelsPerU, opacity: token.opacity }]
  })
  const selectedKeys = layout.keys.filter(key => selected.has(key.id))
  const bounds = selectedKeys.length >= 2 ? computeSelectionBounds(selectedKeys) : undefined
  const selectionBounds = bounds === undefined ? undefined : {
    x: bounds.minX, y: bounds.minY, width: bounds.maxX - bounds.minX, height: bounds.maxY - bounds.minY,
    color: tokens.bounds.color, strokeWidth: tokens.bounds.widthPx / pixelsPerU,
    dash: tokens.bounds.dashPx.map(value => value / pixelsPerU), opacity: tokens.bounds.opacity,
  }
  const anchorKey = anchorKeyId === undefined ? undefined : layout.keys.find(key => key.id === anchorKeyId)
  const anchorOutline = anchorKey && { keyId: anchorKey.id, position: anchorKey.position, rotation: anchorKey.rotation,
    silhouette: computeSilhouette(anchorKey.shape, 0, 0, 0), color: tokens.anchor.color,
    strokeWidth: tokens.anchor.widthPx / pixelsPerU, opacity: tokens.anchor.opacity }
  const hoveredGroup = hover?.type === 'group' ? groups.find(group => group.groupId === hover.groupId) : undefined
  const groupHover = hoveredGroup === undefined ? undefined : { group: hoveredGroup, color: tokens.hover.color,
    strokeWidth: tokens.hover.widthPx / pixelsPerU, opacity: tokens.hover.opacity }
  return { keyOutlines, ...(groupHover ? { groupHover } : {}), ...(selectionBounds ? { selectionBounds } : {}),
    ...(anchorOutline ? { anchorOutline } : {}) }
}
