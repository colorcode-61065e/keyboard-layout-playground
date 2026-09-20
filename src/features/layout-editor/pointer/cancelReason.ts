export type InteractionCancelReason =
  | 'pointer-cancel'
  | 'lost-capture'
  | 'window-blur'
  | 'session-replace'
  | 'navigation-preempt'
  | 'escape'
  | 'detach'

export interface PointerInteractionSnapshot {
  readonly kind: 'idle' | 'move' | 'marquee' | 'control'
  readonly phase: string
  readonly pointerId?: number
  readonly isActive: boolean
  readonly isPending: boolean
}

export interface CancelablePointerInteractionController {
  getInteraction: () => PointerInteractionSnapshot
  ownsPointer: (pointerId: number) => boolean
  cancel: (reason: InteractionCancelReason) => boolean
}

/** A direct-manipulation pointer can lose implicit child capture when ownership moves to the root SVG. */
export function isDescendantCaptureTransferLoss(event: PointerEvent, root: SVGSVGElement) {
  if (event.type !== 'lostpointercapture' || event.target === root) return false
  const target = event.target
  if (!(target instanceof Node) || !root.contains(target)) return false
  try { return root.hasPointerCapture(event.pointerId) } catch { return false }
}
