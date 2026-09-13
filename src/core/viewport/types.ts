import type { Point } from '../model/geometry'

/** Editor runtime only; never part of a document or its undo history. */
export interface ViewportState {
  centerWorld: Point
  pixelsPerU: number
}
export interface ViewportSizePx { width: number; height: number }
export interface ViewBox { x: number; y: number; width: number; height: number }
