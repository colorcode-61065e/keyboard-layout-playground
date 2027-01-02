import { marqueeBounds } from '../../../core/geometry/marquee'
import type { Bounds } from '../../../core/geometry/rect'
import { selectMarquee } from '../../../core/editor/marqueeSelection'
import { beginGesture, cancelGesture, commitGesture, updateGesture } from '../../../core/editor/gesture'
import type { GestureCommitResult, GestureRuntime } from '../../../core/editor/gesture'
import { hitTestEditor } from '../../../core/editor/hitTest'
import type { EditorHitTarget, GroupUiHitArea } from '../../../core/editor/hitTest'
import { hasReachedMoveThreshold } from '../../../core/editor/moveIntent'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { KeyGeometrySnapshot } from '../../../core/geometry/selection'
import type { Point } from '../../../core/model/geometry'
import { layoutHitOrder, layoutItems } from '../../../core/model/items'
import type { KeyboardLayout } from '../../../core/model/layout'
import { isKeyboardControl } from '../viewport/interactions'
import { clientPointToWorld } from '../viewport/svgCoordinates'
import type { HoverTarget } from '../selection/interactions'
import { applySelectionTarget } from '../selection/selectionCommands'
import type { InteractionCancelReason, PointerInteractionSnapshot } from '../pointer/cancelReason'
import { isDescendantCaptureTransferLoss } from '../pointer/cancelReason'
import { createEdgeAutoPanDriver } from '../viewport/edgeAutoPan'
import type { EdgeAutoPanStatus, LiveViewportBridge } from '../viewport/edgeAutoPan'

export interface PendingMove {
  readonly kind: 'pending'
  readonly pointerId: number
  readonly pointerType: string
  readonly pointerDownClient: Point
  readonly pointerDownWorld: Point
  readonly target: Exclude<EditorHitTarget, { readonly type: 'background' }>
  readonly selectionAtPointerDown: SelectionState
  readonly modifier: { readonly additive: boolean }
  readonly selectionOnly: boolean
  readonly thresholdExceeded: boolean
  readonly targetKeyIds: readonly string[]
  readonly anchorKeyId: string
}

export interface ActiveMove {
  readonly kind: 'active'
  readonly pending: PendingMove
  readonly runtime: GestureRuntime
}

export interface MarqueeInteraction {
  readonly kind: 'pending-marquee' | 'active-marquee'
  readonly pointerId: number
  readonly pointerType: string
  readonly pointerDownClient: Point
  readonly pointerDownWorld: Point
  readonly selectionAtPointerDown: SelectionState
  readonly shiftKey: boolean
  readonly backgroundTapAdditive: boolean
}

export type MoveInteractionState = { readonly kind: 'idle' } | PendingMove | ActiveMove | MarqueeInteraction

/** What a move in grid mode shows: the key that decides where the move stops, and its corner on the grid. */
export interface MoveSnapFeedback {
  readonly anchorKeyId: string
  readonly corner: Point
}

interface Options {
  svg: SVGSVGElement
  keyboard: Window
  getLayout: () => KeyboardLayout
  getGroupAreas: () => readonly GroupUiHitArea[]
  getSelection: () => SelectionState
  setSelection: (selection: SelectionState) => void
  setHover: (hover: HoverTarget) => void
  setPreview: (preview: readonly KeyGeometrySnapshot[] | undefined) => void
  /** Set while a move is in grid mode; `undefined` in the other modes and when the move ends. */
  setSnapFeedback?: (feedback: MoveSnapFeedback | undefined) => void
  finishGesture: (result: GestureCommitResult) => void
  setMarqueeBounds?: (bounds: Bounds | undefined) => void
  setMovePhase?: (phase: MoveInteractionState['kind']) => void
  isEditorFocused?: () => boolean
  canStartPointer?: (pointerId: number, pointerType: string, isPrimary: boolean) => boolean
  onOwnershipChange?: (kind: 'move' | 'marquee', pointerId: number, owned: boolean) => void
  getMultiSelectMode?: () => boolean
  viewport?: LiveViewportBridge
  onEdgeAutoPanChange?: (status: EdgeAutoPanStatus) => void
  /**
   * A key tapped with the Select tool: pressed and lifted without reaching the drag threshold. `wasSelected`
   * tells whether it was already selected when pressed. Not called for Multi-select or Shift taps.
   */
  onKeyTap?: (tap: { readonly keyId: string; readonly pointerType: string; readonly wasSelected: boolean }) => void
}

const isMarquee = (state: MoveInteractionState): state is MarqueeInteraction =>
  state.kind === 'pending-marquee' || state.kind === 'active-marquee'

const IDLE: MoveInteractionState = Object.freeze({ kind: 'idle' })

function copySelection(selection: SelectionState): SelectionState {
  return Object.freeze({ selectedKeyIds: Object.freeze([...selection.selectedKeyIds]),
    ...(selection.activeKeyId === undefined ? {} : { activeKeyId: selection.activeKeyId }) })
}

function hoverFromTarget(target: EditorHitTarget): HoverTarget {
  return target.type === 'background' ? undefined : target
}

/** Unified Phase 9A selection + Phase 9B move path; viewport pan listener must attach first. */
export function attachEditorMoveInteractions(options: Options) {
  const { svg, keyboard } = options
  const viewportPanPointers = new Set<number>()
  let state: MoveInteractionState = IDLE
  const showRuntime = (runtime: GestureRuntime | undefined) => {
    options.setPreview(runtime?.displayPreview)
    options.setSnapFeedback?.(runtime?.snappedCorner && runtime.session.kind === 'move'
      ? { anchorKeyId: runtime.session.anchorKeyId, corner: runtime.snappedCorner } : undefined)
  }
  const worldAtClient = (client: Point) => options.viewport?.clientToWorld(client) ?? clientPointToWorld(svg, client)
  const ownership = (value: MoveInteractionState): { kind: 'move' | 'marquee'; pointerId: number } | undefined => {
    if (isMarquee(value)) return { kind: 'marquee', pointerId: value.pointerId }
    if (value.kind === 'pending') return { kind: 'move', pointerId: value.pointerId }
    if (value.kind === 'active') return { kind: 'move', pointerId: value.pending.pointerId }
    return undefined
  }
  const transition = (next: MoveInteractionState) => {
    const previousOwner = ownership(state)
    const nextOwner = ownership(next)
    state = next
    options.setMovePhase?.(next.kind)
    if (previousOwner && (!nextOwner || previousOwner.kind !== nextOwner.kind
      || previousOwner.pointerId !== nextOwner.pointerId)) {
      options.onOwnershipChange?.(previousOwner.kind, previousOwner.pointerId, false)
    }
    if (nextOwner && (!previousOwner || previousOwner.kind !== nextOwner.kind
      || previousOwner.pointerId !== nextOwner.pointerId)) {
      options.onOwnershipChange?.(nextOwner.kind, nextOwner.pointerId, true)
    }
  }
  const targetAt = (event: PointerEvent) => {
    const world = worldAtClient({ x: event.clientX, y: event.clientY })
    return world === undefined ? undefined : hitTestEditor(layoutHitOrder(options.getLayout()), options.getGroupAreas(), world)
  }
  const hoverAt = (event: PointerEvent) => {
    if (event.pointerType === 'touch') options.setHover(undefined)
    else {
      const target = targetAt(event)
      options.setHover(target === undefined ? undefined : hoverFromTarget(target))
    }
  }
  const release = (pointerId: number) => {
    if (svg.hasPointerCapture(pointerId)) svg.releasePointerCapture(pointerId)
  }
  const discard = (reason: InteractionCancelReason, notify = true, releaseCapture = true) => {
    const current = state
    if (current.kind === 'idle') return false
    autoPan?.stop()
    transition(IDLE)
    showRuntime(undefined)
    options.setHover(undefined)
    if (isMarquee(current)) {
      options.setSelection(current.selectionAtPointerDown)
      options.setMarqueeBounds?.(undefined)
      if (releaseCapture) release(current.pointerId)
    }
    if (reason === 'navigation-preempt' && current.kind === 'pending') {
      options.setSelection(current.selectionAtPointerDown)
    }
    if (current.kind === 'active') {
      if (reason === 'navigation-preempt') options.setSelection(current.pending.selectionAtPointerDown)
      if (notify) options.finishGesture(cancelGesture(current.runtime))
      if (releaseCapture) release(current.pending.pointerId)
    }
    return true
  }
  const activate = (pending: PendingMove, pointerCurrent: Point): ActiveMove => {
    const layout = options.getLayout()
    let runtime = beginGesture(layoutItems(layout), pending.targetKeyIds, pending.pointerId, pending.pointerDownWorld, {
      kind: 'move', anchorKeyId: pending.anchorKeyId,
      snapMode: layout.editor.snapMode, gridSpacing: layout.editor.gridSpacing,
    })
    runtime = updateGesture(runtime, pointerCurrent)
    const active: ActiveMove = { kind: 'active', pending, runtime }
    transition(active)
    svg.setPointerCapture(pending.pointerId)
    options.setHover(undefined)
    showRuntime(runtime)
    return active
  }
  const complete = (active: ActiveMove, pointerCurrent: Point | undefined, event?: PointerEvent) => {
    autoPan?.stop()
    const result = pointerCurrent === undefined ? cancelGesture(active.runtime) : commitGesture(active.runtime, pointerCurrent)
    transition(IDLE)
    showRuntime(undefined)
    release(active.pending.pointerId)
    options.finishGesture(result)
    if (event) hoverAt(event)
  }
  const updateMarquee = (current: MarqueeInteraction, world: Point) => {
    const bounds = marqueeBounds(current.pointerDownWorld, world)
    transition({ ...current, kind: 'active-marquee' })
    options.setMarqueeBounds?.(bounds)
    options.setSelection(selectMarquee(layoutItems(options.getLayout()), current.selectionAtPointerDown, bounds, current.shiftKey))
    options.setHover(undefined)
  }
  const updateActiveAtClient = (client: Point) => {
    if (state.kind !== 'active') return
    const world = worldAtClient(client)
    if (!world) return
    const runtime = updateGesture(state.runtime, world)
    transition({ ...state, runtime })
    showRuntime(runtime)
  }
  const autoPan = options.viewport ? createEdgeAutoPanDriver({
    viewport: options.viewport,
    onFrame: updateActiveAtClient,
    onStatusChange: options.onEdgeAutoPanChange,
  }) : undefined
  const down = (event: PointerEvent) => {
    if (event.defaultPrevented) {
      if (isMarquee(state)) discard('pointer-cancel')
      viewportPanPointers.add(event.pointerId)
      options.setHover(undefined)
      return
    }
    if (state.kind !== 'idle' || event.button !== 0 || !(options.canStartPointer?.(
      event.pointerId, event.pointerType, event.isPrimary) ?? event.isPrimary !== false)) return
    const world = worldAtClient({ x: event.clientX, y: event.clientY })
    if (world === undefined) return
    const layout = options.getLayout()
    const target = hitTestEditor(layoutHitOrder(layout), options.getGroupAreas(), world)
    svg.focus({ preventScroll: true })
    const before = options.getSelection()
    const multiSelectMode = options.getMultiSelectMode?.() ?? false
    if (target.type === 'background') {
      transition({ kind: 'pending-marquee', pointerId: event.pointerId, pointerType: event.pointerType,
        pointerDownClient: { x: event.clientX, y: event.clientY }, pointerDownWorld: { ...world },
        selectionAtPointerDown: copySelection(before), shiftKey: event.shiftKey || multiSelectMode,
        backgroundTapAdditive: event.shiftKey })
      // Capture pending background input as well, so release outside the SVG cannot strand the gesture.
      svg.setPointerCapture(event.pointerId)
      options.setHover(undefined)
      return
    }
    if (event.shiftKey && !multiSelectMode) {
      options.setSelection(applySelectionTarget(layout, before, target, true))
      return
    }
    const additive = event.shiftKey || multiSelectMode
    let next: SelectionState
    let targetKeyIds: readonly string[]
    let anchorKeyId: string | undefined
    if (target.type === 'key') {
      const alreadySelected = before.selectedKeyIds.includes(target.keyId)
      next = alreadySelected ? before : applySelectionTarget(layout, before, target, false)
      targetKeyIds = alreadySelected ? [...before.selectedKeyIds] : [target.keyId]
      anchorKeyId = target.keyId
    } else {
      const members = layoutItems(layout).filter(key => key.groupId === target.groupId).map(key => key.id)
      if (members.length === 0) return
      next = applySelectionTarget(layout, before, target, false)
      targetKeyIds = members
      anchorKeyId = next.activeKeyId
    }
    if (!additive && next !== before) options.setSelection(next)
    if (anchorKeyId === undefined || targetKeyIds.length === 0) return
    transition(Object.freeze({
      kind: 'pending', pointerId: event.pointerId, pointerType: event.pointerType,
      pointerDownClient: Object.freeze({ x: event.clientX, y: event.clientY }),
      pointerDownWorld: Object.freeze({ ...world }), target,
      selectionAtPointerDown: copySelection(before), modifier: Object.freeze({ additive }),
      selectionOnly: additive, thresholdExceeded: false,
      targetKeyIds: Object.freeze([...targetKeyIds]), anchorKeyId,
    }))
  }
  const move = (event: PointerEvent) => {
    if (viewportPanPointers.has(event.pointerId) || event.defaultPrevented) {
      options.setHover(undefined)
      return
    }
    if (state.kind === 'idle') {
      if ((event.pointerType === 'mouse' || event.pointerType === 'pen') && event.buttons === 0) hoverAt(event)
      else if (event.pointerType === 'touch') options.setHover(undefined)
      return
    }
    if (isMarquee(state)) {
      if (event.pointerId !== state.pointerId) return
      const world = worldAtClient({ x: event.clientX, y: event.clientY })
      if (!world || (state.kind === 'pending-marquee' && !hasReachedMoveThreshold(
        state.pointerDownClient, { x: event.clientX, y: event.clientY }, state.pointerType))) return
      updateMarquee(state, world)
      event.preventDefault()
      return
    }
    const pointerId = state.kind === 'pending' ? state.pointerId : state.pending.pointerId
    if (event.pointerId !== pointerId) return
    const clientPoint = { x: event.clientX, y: event.clientY }
    const world = worldAtClient(clientPoint)
    if (world === undefined) return
    if (state.kind === 'pending') {
      if (!hasReachedMoveThreshold(state.pointerDownClient, { x: event.clientX, y: event.clientY }, state.pointerType)) return
      if (state.selectionOnly) {
        if (!state.thresholdExceeded) transition({ ...state, thresholdExceeded: true })
      } else {
        activate(state, world)
        autoPan?.updatePointer(clientPoint)
      }
    } else {
      updateActiveAtClient(clientPoint)
      autoPan?.updatePointer(clientPoint)
    }
    event.preventDefault()
  }
  const up = (event: PointerEvent) => {
    if (viewportPanPointers.delete(event.pointerId)) return
    if (state.kind === 'idle') return
    if (isMarquee(state)) {
      if (event.pointerId !== state.pointerId) return
      const current = state
      const world = worldAtClient({ x: event.clientX, y: event.clientY })
      if (!world) { discard('pointer-cancel'); return }
      if (current.kind === 'active-marquee' || hasReachedMoveThreshold(
        current.pointerDownClient, { x: event.clientX, y: event.clientY }, current.pointerType)) {
        updateMarquee(current, world)
      } else {
        options.setSelection(applySelectionTarget(options.getLayout(), current.selectionAtPointerDown,
          { type: 'background' }, current.backgroundTapAdditive))
      }
      transition(IDLE)
      options.setMarqueeBounds?.(undefined)
      release(current.pointerId)
      hoverAt(event)
      return
    }
    const pointerId = state.kind === 'pending' ? state.pointerId : state.pending.pointerId
    if (event.pointerId !== pointerId) return
    const world = worldAtClient({ x: event.clientX, y: event.clientY })
    if (state.kind === 'pending') {
      const pending = state
      const reachedThreshold = hasReachedMoveThreshold(pending.pointerDownClient,
        { x: event.clientX, y: event.clientY }, pending.pointerType)
      if (pending.selectionOnly) {
        transition(IDLE)
        if (!pending.thresholdExceeded && !reachedThreshold) {
          options.setSelection(applySelectionTarget(options.getLayout(), pending.selectionAtPointerDown,
            pending.target, true))
        }
        hoverAt(event)
        return
      }
      if (world !== undefined && reachedThreshold) {
        complete(activate(pending, world), world, event)
      } else {
        transition(IDLE)
        if (pending.target.type === 'key') {
          options.setSelection(applySelectionTarget(options.getLayout(), options.getSelection(), pending.target, false))
          const keyId = pending.target.keyId
          options.onKeyTap?.({ keyId, pointerType: pending.pointerType,
            wasSelected: pending.selectionAtPointerDown.selectedKeyIds.includes(keyId) })
        }
        hoverAt(event)
      }
      return
    }
    complete(state, world, event)
  }
  const cancelPointer = (event: PointerEvent) => {
    if (isDescendantCaptureTransferLoss(event, svg)) return
    viewportPanPointers.delete(event.pointerId)
    const reason = event.type === 'lostpointercapture' ? 'lost-capture' : 'pointer-cancel'
    if (isMarquee(state)) { if (event.pointerId === state.pointerId) discard(reason, true, reason !== 'lost-capture'); return }
    const pointerId = state.kind === 'pending' ? state.pointerId : state.kind === 'active' ? state.pending.pointerId : undefined
    if (event.pointerId === pointerId) discard(reason, true, reason !== 'lost-capture')
  }
  const leave = () => { if (state.kind !== 'active') options.setHover(undefined) }
  const keydown = (event: KeyboardEvent) => {
    if (event.code !== 'Escape' || event.defaultPrevented || isKeyboardControl(event.target)
      || !(options.isEditorFocused?.() ?? true)) return
    if (state.kind !== 'idle') {
      discard('escape')
      event.preventDefault()
      return
    }
    options.setSelection(applySelectionTarget(options.getLayout(), options.getSelection(), { type: 'background' }, false))
    options.setHover(undefined)
  }
  const blur = () => discard('window-blur')
  svg.addEventListener('pointerdown', down)
  svg.addEventListener('pointermove', move)
  svg.addEventListener('pointerup', up)
  svg.addEventListener('pointercancel', cancelPointer)
  svg.addEventListener('lostpointercapture', cancelPointer)
  svg.addEventListener('pointerleave', leave)
  svg.addEventListener('blur', blur)
  keyboard.addEventListener('keydown', keydown)
  keyboard.addEventListener('blur', blur)
  return {
    getState: () => state,
    getInteraction: (): PointerInteractionSnapshot => {
      if (isMarquee(state)) return { kind: 'marquee', phase: state.kind, pointerId: state.pointerId,
        isActive: state.kind === 'active-marquee', isPending: state.kind === 'pending-marquee' }
      if (state.kind === 'pending') return { kind: 'move', phase: state.kind, pointerId: state.pointerId,
        isActive: false, isPending: true }
      if (state.kind === 'active') return { kind: 'move', phase: state.kind, pointerId: state.pending.pointerId,
        isActive: true, isPending: false }
      return { kind: 'idle', phase: 'idle', isActive: false, isPending: false }
    },
    ownsPointer: (pointerId: number) => ownership(state)?.pointerId === pointerId,
    cancel: (reason: InteractionCancelReason = 'pointer-cancel') => discard(reason),
    detach: () => {
      svg.removeEventListener('pointerdown', down)
      svg.removeEventListener('pointermove', move)
      svg.removeEventListener('pointerup', up)
      svg.removeEventListener('pointercancel', cancelPointer)
      svg.removeEventListener('lostpointercapture', cancelPointer)
      svg.removeEventListener('pointerleave', leave)
      svg.removeEventListener('blur', blur)
      keyboard.removeEventListener('keydown', keydown)
      keyboard.removeEventListener('blur', blur)
      discard('detach', false)
      autoPan?.stop()
      viewportPanPointers.clear()
    },
  }
}
