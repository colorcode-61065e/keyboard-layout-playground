import type { SelectionState } from '../../../core/editor/selectionState'
import { localItemBounds } from '../../../core/geometry/keyShape'
import { keyAnchorWorld } from '../../../core/geometry/rotation'
import { boundsAnchors } from '../../../core/geometry/rect'
import type { Anchor } from '../../../core/geometry/rect'
import type { ResizeHandle } from '../../../core/geometry/resize'
import { computeSelectionBounds } from '../../../core/geometry/selection'
import { localToWorld } from '../../../core/geometry/transform'
import { layoutItems } from '../../../core/model/items'
import type { LayoutItem } from '../../../core/model/items'
import type { KeyboardLayout } from '../../../core/model/layout'
import { DEFAULT_EDITOR_CONTROL_TOKENS as T } from './tokens'
import type { EditorControlTarget, EditorControlVisualModel, ResizeHandleVisual, RotationControlVisual, TransformMode } from './types'

const RESIZE_POINTS: readonly [ResizeHandle, Anchor, string][] = [
  ['top-left', 'top-left', 'nwse-resize'], ['top', 'top-center', 'ns-resize'],
  ['top-right', 'top-right', 'nesw-resize'], ['right', 'center-right', 'ew-resize'],
  ['bottom-right', 'bottom-right', 'nwse-resize'], ['bottom', 'bottom-center', 'ns-resize'],
  ['bottom-left', 'bottom-left', 'nesw-resize'], ['left', 'center-left', 'ew-resize'],
]

function selectedKeys(layout: KeyboardLayout, selection: SelectionState): LayoutItem[] {
  const ids = new Set(selection.selectedKeyIds)
  return layoutItems(layout).filter(key => ids.has(key.id))
}

function keyRotationControl(key: LayoutItem, anchor: Anchor, pixelsPerU: number,
  scope: 'single' | 'individual'): RotationControlVisual {
  const bounds = localItemBounds(key)
  const topCenter = boundsAnchors(bounds)['top-center']
  const handleLocal = { x: topCenter.x, y: topCenter.y - T.rotationHandleOffsetPx / pixelsPerU }
  return {
    target: { type: 'rotation-handle', scope, keyId: key.id },
    pivot: keyAnchorWorld(key, anchor),
    frameTopCenter: localToWorld(topCenter, key.position, key.rotation),
    handlePosition: localToWorld(handleLocal, key.position, key.rotation),
    pivotSize: T.pivotMarkerSizePx / pixelsPerU,
    handleSize: T.rotationHandleSizePx / pixelsPerU,
    handleHitSizePx: T.rotationHandleHitSizePx,
    guideWidth: T.guideWidthPx / pixelsPerU,
  }
}

function selectionRotationControl(keys: readonly LayoutItem[], anchor: Anchor, pixelsPerU: number): RotationControlVisual | undefined {
  const bounds = computeSelectionBounds(keys)
  if (bounds === undefined) return undefined
  const anchors = boundsAnchors(bounds)
  return {
    target: { type: 'rotation-handle', scope: 'selection' },
    pivot: anchors[anchor],
    frameTopCenter: anchors['top-center'],
    handlePosition: { x: anchors['top-center'].x, y: anchors['top-center'].y - T.rotationHandleOffsetPx / pixelsPerU },
    pivotSize: T.pivotMarkerSizePx / pixelsPerU,
    handleSize: T.rotationHandleSizePx / pixelsPerU,
    handleHitSizePx: T.rotationHandleHitSizePx,
    guideWidth: T.guideWidthPx / pixelsPerU,
  }
}

function resizeControls(key: LayoutItem, pixelsPerU: number): ResizeHandleVisual[] {
  const primary = boundsAnchors({ minX: 0, minY: 0, maxX: key.shape.primary.width, maxY: key.shape.primary.height })
  return RESIZE_POINTS.map(([handle, anchor, cursor]) => ({
    target: { type: 'resize-handle', handle, keyId: key.id },
    position: localToWorld(primary[anchor], key.position, key.rotation),
    size: T.handleSizePx / pixelsPerU,
    hitSizePx: T.handleHitSizePx,
    guideWidth: T.guideWidthPx / pixelsPerU,
    cursor,
  }))
}

export function defaultTransformMode(selectionCount: number): TransformMode {
  return selectionCount <= 1 ? 'resize' : 'rotate-selection'
}

export function normalizeTransformMode(mode: TransformMode, selectionCount: number): TransformMode {
  if (selectionCount === 1) return mode === 'rotate-selection' ? 'rotate-individual' : mode
  if (selectionCount > 1) return mode === 'resize' ? 'rotate-selection' : mode
  return 'resize'
}

/** Pure Editor-only projection. All dimensions derived from px are excluded from Formal Geometry. */
export function computeEditorControlVisual(layout: KeyboardLayout, selection: SelectionState,
  mode: TransformMode, anchor: Anchor, pixelsPerU: number): EditorControlVisualModel {
  if (!Number.isFinite(pixelsPerU) || pixelsPerU <= 0) throw new RangeError('pixelsPerU must be positive and finite')
  const keys = selectedKeys(layout, selection)
  const normalizedMode = normalizeTransformMode(mode, keys.length)
  let resizeHandles: readonly ResizeHandleVisual[] = []
  let rotationControls: readonly RotationControlVisual[] = []
  if (keys.length === 1 && normalizedMode === 'resize') resizeHandles = resizeControls(keys[0], pixelsPerU)
  else if (keys.length > 0 && normalizedMode === 'rotate-individual') {
    const scope = keys.length === 1 ? 'single' : 'individual'
    rotationControls = keys.map(key => keyRotationControl(key, anchor, pixelsPerU, scope))
  } else if (keys.length > 1 && normalizedMode === 'rotate-selection') {
    const control = selectionRotationControl(keys, anchor, pixelsPerU)
    if (control) rotationControls = [control]
  }
  return { mode: normalizedMode, anchor, resizeHandles, rotationControls }
}

export function sameControlTarget(a: EditorControlTarget | undefined, b: EditorControlTarget | undefined): boolean {
  if (a === undefined || b === undefined || a.type !== b.type) return a === b
  return a.type === 'resize-handle' && b.type === 'resize-handle'
    ? a.handle === b.handle && a.keyId === b.keyId
    : a.type === 'rotation-handle' && b.type === 'rotation-handle'
      && a.scope === b.scope && a.keyId === b.keyId
}

export function freezeControlFrame(visual: EditorControlVisualModel, target: EditorControlTarget): EditorControlVisualModel {
  return {
    ...visual,
    resizeHandles: visual.resizeHandles.filter(item => sameControlTarget(item.target, target)),
    rotationControls: visual.rotationControls.filter(item => sameControlTarget(item.target, target)),
  }
}
