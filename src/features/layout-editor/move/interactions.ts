import { beginGesture, cancelGesture, commitGesture, updateGesture } from '../../../core/editor/gesture'
import type { GestureCommitResult, GestureRuntime } from '../../../core/editor/gesture'
import { hitTestEditor } from '../../../core/editor/hitTest'
import type { EditorHitTarget, GroupUiHitArea } from '../../../core/editor/hitTest'
import { hasReachedMoveThreshold } from '../../../core/editor/moveIntent'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { KeyGeometrySnapshot } from '../../../core/geometry/selection'
import type { Point } from '../../../core/model/geometry'
import type { KeyboardLayout } from '../../../core/model/layout'
import { isKeyboardControl } from '../viewport/interactions'
import { clientPointToWorld } from '../viewport/svgCoordinates'
import type { HoverTarget } from '../selection/interactions'
import { applySelectionTarget } from '../selection/selectionCommands'

export interface PendingMove {
  readonly kind: 'pending'
  readonly pointerId: number
  readonly pointerType: string
  readonly pointerDownClient: Point
  readonly pointerDownWorld: Point
  readonly target: Exclude<EditorHitTarget, { readonly type: 'background' }>
  readonly selectionAtPointerDown: SelectionState
  readonly modifier: { readonly shiftKey: false }
  readonly targetKeyIds: readonly string[]
  readonly anchorKeyId: string
}

export interface ActiveMove {
  readonly kind: 'active'
  readonly pending: PendingMove
  readonly runtime: GestureRuntime
}

export type MoveInteractionState = { readonly kind: 'idle' } | PendingMove | ActiveMove

interface Options {
  svg: SVGSVGElement
  keyboard: Window
  getLayout: () => KeyboardLayout
  getGroupAreas: () => readonly GroupUiHitArea[]
  getSelection: () => SelectionState
  setSelection: (selection: SelectionState) => void
  setHover: (hover: HoverTarget) => void
  setPreview: (preview: readonly KeyGeometrySnapshot[] | undefined) => void
  finishGesture: (result: GestureCommitResult) => void
  setMovePhase?: (phase: MoveInteractionState['kind']) => void
  isEditorFocused?: () => boolean
}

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
  const transition = (next: MoveInteractionState) => {
    state = next
    options.setMovePhase?.(next.kind)
  }
  const targetAt = (event: PointerEvent) => {
    const world = clientPointToWorld(svg, { x: event.clientX, y: event.clientY })
    return world === undefined ? undefined : hitTestEditor(options.getLayout().keys, options.getGroupAreas(), world)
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
  const discard = (notify: boolean) => {
    const current = state
    if (current.kind === 'idle') return
    transition(IDLE)
    options.setPreview(undefined)
    options.setHover(undefined)
    if (current.kind === 'active') {
      if (notify) options.finishGesture(cancelGesture(current.runtime))
      release(current.pending.pointerId)
    }
  }
  const activate = (pending: PendingMove, pointerCurrent: Point): ActiveMove => {
    const layout = options.getLayout()
    let runtime = beginGesture(layout.keys, pending.targetKeyIds, pending.pointerId, pending.pointerDownWorld, {
      kind: 'move', anchorKeyId: pending.anchorKeyId,
      snapMode: layout.editor.snapMode, gridSpacing: layout.editor.gridSpacing,
    })
    runtime = updateGesture(runtime, pointerCurrent)
    const active: ActiveMove = { kind: 'active', pending, runtime }
    transition(active)
    svg.setPointerCapture(pending.pointerId)
    options.setHover(undefined)
    options.setPreview(runtime.displayPreview)
    return active
  }
  const complete = (active: ActiveMove, pointerCurrent: Point | undefined, event?: PointerEvent) => {
    const result = pointerCurrent === undefined ? cancelGesture(active.runtime) : commitGesture(active.runtime, pointerCurrent)
    transition(IDLE)
    options.setPreview(undefined)
    release(active.pending.pointerId)
    options.finishGesture(result)
    if (event) hoverAt(event)
  }
  const down = (event: PointerEvent) => {
    if (event.defaultPrevented) {
      viewportPanPointers.add(event.pointerId)
      options.setHover(undefined)
      return
    }
    if (state.kind !== 'idle' || event.button !== 0 || event.isPrimary === false) return
    const world = clientPointToWorld(svg, { x: event.clientX, y: event.clientY })
    if (world === undefined) return
    const layout = options.getLayout()
    const target = hitTestEditor(layout.keys, options.getGroupAreas(), world)
    svg.focus({ preventScroll: true })
    const before = options.getSelection()
    if (event.shiftKey || target.type === 'background') {
      options.setSelection(applySelectionTarget(layout, before, target, event.shiftKey))
      return
    }
    let next: SelectionState
    let targetKeyIds: readonly string[]
    let anchorKeyId: string | undefined
    if (target.type === 'key') {
      const alreadySelected = before.selectedKeyIds.includes(target.keyId)
      next = alreadySelected ? before : applySelectionTarget(layout, before, target, false)
      targetKeyIds = alreadySelected ? [...before.selectedKeyIds] : [target.keyId]
      anchorKeyId = target.keyId
    } else {
      const members = layout.keys.filter(key => key.groupId === target.groupId).map(key => key.id)
      if (members.length === 0) return
      next = applySelectionTarget(layout, before, target, false)
      targetKeyIds = members
      anchorKeyId = next.activeKeyId
    }
    if (next !== before) options.setSelection(next)
    if (anchorKeyId === undefined || targetKeyIds.length === 0) return
    transition(Object.freeze({
      kind: 'pending', pointerId: event.pointerId, pointerType: event.pointerType,
      pointerDownClient: Object.freeze({ x: event.clientX, y: event.clientY }),
      pointerDownWorld: Object.freeze({ ...world }), target,
      selectionAtPointerDown: copySelection(before), modifier: Object.freeze({ shiftKey: false }),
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
    const pointerId = state.kind === 'pending' ? state.pointerId : state.pending.pointerId
    if (event.pointerId !== pointerId) return
    const world = clientPointToWorld(svg, { x: event.clientX, y: event.clientY })
    if (world === undefined) return
    if (state.kind === 'pending') {
      if (!hasReachedMoveThreshold(state.pointerDownClient, { x: event.clientX, y: event.clientY }, state.pointerType)) return
      activate(state, world)
    } else {
      const runtime = updateGesture(state.runtime, world)
      transition({ ...state, runtime })
      options.setPreview(runtime.displayPreview)
    }
    event.preventDefault()
  }
  const up = (event: PointerEvent) => {
    if (viewportPanPointers.delete(event.pointerId)) return
    if (state.kind === 'idle') return
    const pointerId = state.kind === 'pending' ? state.pointerId : state.pending.pointerId
    if (event.pointerId !== pointerId) return
    const world = clientPointToWorld(svg, { x: event.clientX, y: event.clientY })
    if (state.kind === 'pending') {
      const pending = state
      if (world !== undefined && hasReachedMoveThreshold(pending.pointerDownClient,
        { x: event.clientX, y: event.clientY }, pending.pointerType)) {
        complete(activate(pending, world), world, event)
      } else {
        transition(IDLE)
        if (pending.target.type === 'key') {
          options.setSelection(applySelectionTarget(options.getLayout(), options.getSelection(), pending.target, false))
        }
        hoverAt(event)
      }
      return
    }
    complete(state, world, event)
  }
  const cancelPointer = (event: PointerEvent) => {
    viewportPanPointers.delete(event.pointerId)
    const pointerId = state.kind === 'pending' ? state.pointerId : state.kind === 'active' ? state.pending.pointerId : undefined
    if (event.pointerId === pointerId) discard(true)
  }
  const leave = () => { if (state.kind !== 'active') options.setHover(undefined) }
  const keydown = (event: KeyboardEvent) => {
    if (event.code !== 'Escape' || event.defaultPrevented || isKeyboardControl(event.target)
      || !(options.isEditorFocused?.() ?? true)) return
    if (state.kind !== 'idle') {
      discard(true)
      event.preventDefault()
      return
    }
    options.setSelection(applySelectionTarget(options.getLayout(), options.getSelection(), { type: 'background' }, false))
    options.setHover(undefined)
  }
  const blur = () => discard(true)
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
    cancel: () => discard(true),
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
      if (state.kind === 'active') release(state.pending.pointerId)
      state = IDLE
      viewportPanPointers.clear()
    },
  }
}
