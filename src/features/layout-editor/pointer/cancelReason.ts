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
