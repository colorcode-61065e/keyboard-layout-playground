import { beginGesture, cancelGesture, commitGesture, updateGesture } from '../../../core/editor/gesture'
import type { GestureCommitResult, GestureRuntime } from '../../../core/editor/gesture'
import type { HistoryState } from '../../../core/editor/history'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { Anchor } from '../../../core/geometry/rect'
import type { KeyGeometrySnapshot } from '../../../core/geometry/selection'
import type { Point } from '../../../core/model/geometry'
import { layoutItems } from '../../../core/model/items'
import type { KeyboardLayout } from '../../../core/model/layout'
import type { HoverTarget } from '../selection/interactions'
import { isKeyboardControl } from '../viewport/interactions'
import { clientPointToWorld, worldPointToClient } from '../viewport/svgCoordinates'
import { freezeControlFrame } from './controlVisual'
import type { EditorControlTarget, EditorControlVisualModel } from './types'
import type { InteractionCancelReason, PointerInteractionSnapshot } from '../pointer/cancelReason'
import { DEFAULT_EDITOR_CONTROL_TOKENS as T } from './tokens'

export type ControlGestureKind = 'idle' | 'rotation' | 'resize'

export interface ControlGestureAppearance {
  readonly kind: ControlGestureKind
  readonly target?: EditorControlTarget
  readonly candidateValid: boolean
}

interface ActiveControlGesture {
  readonly target: EditorControlTarget
  readonly runtime: GestureRuntime
}

interface Options {
  svg: SVGSVGElement
  keyboard: Window
  getLayout: () => KeyboardLayout
  getSelection: () => SelectionState
  getAnchor: () => Anchor
  getControls: () => EditorControlVisualModel
  getHistory: () => HistoryState
  isMoveBlocked: () => boolean
  setHover: (hover: HoverTarget) => void
  setPreview: (preview: readonly KeyGeometrySnapshot[] | undefined) => void
  setFrozenControls: (visual: EditorControlVisualModel | undefined) => void
  setControlHover: (target: EditorControlTarget | undefined) => void
  setAppearance: (appearance: ControlGestureAppearance) => void
  finishGesture: (result: GestureCommitResult) => void
  undo: () => void
  redo: () => void
  isEditorFocused?: () => boolean
  onOwnershipChange?: (pointerId: number, owned: boolean) => void
}

const IDLE: ControlGestureAppearance = Object.freeze({ kind: 'idle', candidateValid: true })

/** Screen-px hit areas remain independent from the formal key and group hit targets. */
export function hitTestEditorControls(svg: SVGSVGElement, visual: EditorControlVisualModel,
  client: Point, pointerType = 'mouse'): EditorControlTarget | undefined {
  const candidates: { target: EditorControlTarget; distance: number; order: number }[] = []
  let order = 0
  for (const control of [...visual.rotationControls].reverse()) {
    const center = worldPointToClient(svg, control.handlePosition)
    const distance = center ? Math.hypot(client.x - center.x, client.y - center.y) : Number.POSITIVE_INFINITY
    const diameter = pointerType === 'touch' ? T.touchRotationHandleHitSizePx : control.handleHitSizePx
    if (distance <= diameter / 2) candidates.push({ target: control.target, distance, order })
    order++
  }
  for (const handle of [...visual.resizeHandles].reverse()) {
    const center = worldPointToClient(svg, handle.position)
    if (center) {
      const dx = client.x - center.x
      const dy = client.y - center.y
      const distance = Math.hypot(dx, dy)
      const hit = pointerType === 'touch'
        ? distance <= T.touchHandleHitSizePx / 2
        : Math.abs(dx) <= handle.hitSizePx / 2 && Math.abs(dy) <= handle.hitSizePx / 2
      if (hit) candidates.push({ target: handle.target, distance, order })
    }
    order++
  }
  candidates.sort((a, b) => a.distance - b.distance || a.order - b.order)
  return candidates[0]?.target
}

/** Attaches after viewport ownership and before Key/Group move ownership. */
export function attachEditorControlInteractions(options: Options) {
  const { svg, keyboard } = options
  let active: ActiveControlGesture | undefined

  const release = (pointerId: number) => {
    if (svg.hasPointerCapture(pointerId)) svg.releasePointerCapture(pointerId)
  }
  const finish = (result: GestureCommitResult, releaseCapture = true) => {
    const current = active
    active = undefined
    options.setPreview(undefined)
    options.setFrozenControls(undefined)
    options.setControlHover(undefined)
    options.setAppearance(IDLE)
    if (current) options.onOwnershipChange?.(current.runtime.session.pointerId, false)
    if (current && releaseCapture) release(current.runtime.session.pointerId)
    options.finishGesture(result)
  }
  const clearTransients = () => {
    options.setPreview(undefined)
    options.setFrozenControls(undefined)
    options.setControlHover(undefined)
    options.setAppearance(IDLE)
  }
  const cancel = (_reason: InteractionCancelReason, notify = true, releaseCapture = true) => {
    if (!active) {
      if (_reason === 'navigation-preempt') clearTransients()
      return false
    }
    const result = cancelGesture(active.runtime)
    if (notify) finish(result, releaseCapture)
    else {
      const pointerId = active.runtime.session.pointerId
      active = undefined
      clearTransients()
      options.onOwnershipChange?.(pointerId, false)
      if (releaseCapture) release(pointerId)
    }
    return true
  }
  const targetAt = (event: PointerEvent) => hitTestEditorControls(svg, options.getControls(),
    { x: event.clientX, y: event.clientY }, event.pointerType)

  const down = (event: PointerEvent) => {
    if (event.defaultPrevented) return
    if (active) {
      event.preventDefault()
      event.stopImmediatePropagation()
      return
    }
    if (options.isMoveBlocked() || event.button !== 0 || event.isPrimary === false) return
    const target = targetAt(event)
    if (!target) return
    const pointerStart = clientPointToWorld(svg, { x: event.clientX, y: event.clientY })
    if (!pointerStart) return
    const layout = options.getLayout()
    const selection = options.getSelection()
    const selected = new Set(selection.selectedKeyIds)
    const items = layoutItems(layout)
    const targetKeyIds = items.filter(key => selected.has(key.id)).map(key => key.id)
    if (targetKeyIds.length === 0) return
    const gestureOptions = target.type === 'resize-handle'
      ? { kind: 'resize' as const, handle: target.handle }
      : target.scope === 'selection'
        ? { kind: 'rotate-selection' as const, anchor: options.getAnchor() }
        : { kind: 'rotate-individual' as const, anchor: options.getAnchor(), referenceKeyId: target.keyId! }
    const runtime = beginGesture(items, targetKeyIds, event.pointerId, pointerStart, gestureOptions)
    active = { target, runtime }
    options.onOwnershipChange?.(event.pointerId, true)
    options.setFrozenControls(freezeControlFrame(options.getControls(), target))
    options.setPreview(runtime.displayPreview)
    options.setHover(undefined)
    options.setControlHover(target)
    options.setAppearance({ kind: target.type === 'resize-handle' ? 'resize' : 'rotation', target,
      candidateValid: runtime.candidateValid })
    svg.setPointerCapture(event.pointerId)
    svg.focus({ preventScroll: true })
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  const move = (event: PointerEvent) => {
    if (active) {
      if (event.pointerId === active.runtime.session.pointerId) {
        const world = clientPointToWorld(svg, { x: event.clientX, y: event.clientY })
        if (world) {
          const runtime = updateGesture(active.runtime, world)
          active = { ...active, runtime }
          options.setPreview(runtime.displayPreview)
          options.setAppearance({ kind: active.target.type === 'resize-handle' ? 'resize' : 'rotation',
            target: active.target, candidateValid: runtime.candidateValid })
        }
      }
      event.preventDefault()
      event.stopImmediatePropagation()
      return
    }
    if (event.defaultPrevented || options.isMoveBlocked()) return
    if (event.pointerType === 'touch' || event.buttons !== 0) {
      options.setControlHover(undefined)
      return
    }
    const target = targetAt(event)
    options.setControlHover(target)
    if (target) {
      options.setHover(undefined)
      event.stopImmediatePropagation()
    }
  }
  const up = (event: PointerEvent) => {
    if (!active || event.pointerId !== active.runtime.session.pointerId) return
    const world = clientPointToWorld(svg, { x: event.clientX, y: event.clientY })
    const result = world ? commitGesture(active.runtime, world) : cancelGesture(active.runtime)
    finish(result)
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  const cancelPointer = (event: PointerEvent) => {
    if (!active || event.pointerId !== active.runtime.session.pointerId) return
    const reason = event.type === 'lostpointercapture' ? 'lost-capture' : 'pointer-cancel'
    cancel(reason, true, reason !== 'lost-capture')
    event.stopImmediatePropagation()
  }
  const leave = () => { if (!active) options.setControlHover(undefined) }
  const keydown = (event: KeyboardEvent) => {
    if (event.code === 'Escape' && active) {
      cancel('escape')
      event.preventDefault()
      event.stopImmediatePropagation()
      return
    }
    if (active || options.isMoveBlocked() || event.defaultPrevented || isKeyboardControl(event.target)
      || !(options.isEditorFocused?.() ?? true)) return
    const modifier = event.ctrlKey || event.metaKey
    const undo = modifier && event.code === 'KeyZ' && !event.shiftKey
    const redo = modifier && ((event.code === 'KeyZ' && event.shiftKey) || (event.ctrlKey && event.code === 'KeyY'))
    if (!undo && !redo) return
    if (undo ? options.getHistory().past.length > 0 : options.getHistory().future.length > 0) {
      if (undo) options.undo()
      else options.redo()
    }
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  const blur = () => cancel('window-blur')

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
    getActive: () => active,
    getInteraction: (): PointerInteractionSnapshot => active
      ? { kind: 'control', phase: active.target.type === 'resize-handle' ? 'resize' : 'rotation',
          pointerId: active.runtime.session.pointerId, isActive: true, isPending: false }
      : { kind: 'idle', phase: 'idle', isActive: false, isPending: false },
    ownsPointer: (pointerId: number) => active?.runtime.session.pointerId === pointerId,
    cancel: (reason: InteractionCancelReason = 'pointer-cancel') => cancel(reason),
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
      cancel('detach', false)
    },
  }
}
