import type { Anchor } from '../../../core/geometry/rect'
import type { ResizeHandle } from '../../../core/geometry/resize'
import type { Point } from '../../../core/model/geometry'

export type TransformMode = 'resize' | 'rotate-individual' | 'rotate-selection'

export type EditorControlTarget =
  | { readonly type: 'resize-handle'; readonly handle: ResizeHandle; readonly keyId: string }
  | { readonly type: 'rotation-handle'; readonly scope: 'single' | 'individual' | 'selection'; readonly keyId?: string }

export interface ResizeHandleVisual {
  readonly target: Extract<EditorControlTarget, { readonly type: 'resize-handle' }>
  readonly position: Point
  readonly size: number
  readonly hitSizePx: number
  readonly guideWidth: number
  readonly cursor: string
}

export interface RotationControlVisual {
  readonly target: Extract<EditorControlTarget, { readonly type: 'rotation-handle' }>
  readonly pivot: Point
  readonly frameTopCenter: Point
  readonly handlePosition: Point
  readonly pivotSize: number
  readonly handleSize: number
  readonly handleHitSizePx: number
  readonly guideWidth: number
}

export interface EditorControlVisualModel {
  readonly mode: TransformMode
  readonly anchor: Anchor
  readonly resizeHandles: readonly ResizeHandleVisual[]
  readonly rotationControls: readonly RotationControlVisual[]
}
