import { hasReachedMoveThreshold } from '../../../core/editor/moveIntent'
import type { Point } from '../../../core/model/geometry'
import type { EditorSettings, Key } from '../../../core/model/layout'
import { createKeyFromPalettePreset } from '../palette/presets'
import { isKeySet, placementSize } from '../palette/keySets'
import type { PlacementItem } from '../palette/keySets'
import { isKeyboardControl } from '../viewport/interactions'
import { clientPointToWorld } from '../viewport/svgCoordinates'
import { createPlacementSnapshot, placementCandidate } from './placement'
import type { PlacementCandidate, PlacementSnapshot } from './placement'
import { liftedTouchClientPoint, TOUCH_SET_HOLD_MS, touchPaletteIntent } from './touchPlacement'
import type { TouchPaletteIntent } from './touchPlacement'
import type { LiveViewportBridge } from '../viewport/edgeAutoPan'

export interface PlacementAppearance {
  readonly phase: 'idle' | 'armed' | 'pending-drag' | 'drag' | 'placing'
  readonly preset?: PlacementItem
  /** The key a preset would add. */
  readonly previewKey?: Key
  /** Where the top left of a set would go: its keys do not change while it moves. */
  readonly previewPosition?: Point
  /** The preview's corner that is on the grid (World). */
  readonly snappedCorner?: Point
}
interface PointerPlacement {
  readonly pointerId: number
  readonly pointerType: string
  readonly startClient: Point
  readonly capture: Element
  readonly origin: 'palette' | 'canvas'
  candidate: PlacementSnapshot
  readonly canvasDirection: -1 | 1
  currentClient: Point
  dragged: boolean
  thresholdExceeded: boolean
  touchIntent: TouchPaletteIntent
  /** A set's card pressed by a finger: it drags after a long press, since the cards scroll towards the canvas too. */
  hold?: ReturnType<typeof setTimeout>
  held?: boolean
}
interface SuppressedClick { readonly pointerId: number; readonly presetId: string }
export interface PlacementInteractionOptions {
  readonly svg: SVGSVGElement
  readonly keyboard: Window
  readonly getSettings: () => EditorSettings
  readonly isBlocked: () => boolean
  commit(item: PlacementItem, position: Point): boolean
  readonly setAppearance: (appearance: PlacementAppearance) => void
  readonly setPointerActive?: (active: boolean) => void
  readonly isCanvasPoint?: (point: Point) => boolean
  readonly isEditorFocused?: () => boolean
  readonly onCancel?: () => void
  readonly onOwnershipChange?: (owned: boolean) => void
  readonly viewport?: LiveViewportBridge
}

/** Rect is used only for the viewport's input surface, never for Formal geometry. */
export function isCanvasClientPoint(svg: SVGSVGElement, point: Point): boolean {
  if (![point.x, point.y].every(Number.isFinite)) return false
  const rect = svg.getBoundingClientRect()
  if (point.x < rect.left || point.x > rect.right || point.y < rect.top || point.y > rect.bottom) return false
  const surface = svg.ownerDocument.elementFromPoint(point.x, point.y)
  return surface === svg || (surface !== null && svg.contains(surface))
}

/** Capture listeners arbitrate placement before normal Move/Marquee/Control listeners. */
export function attachPlacementInteractions(options: PlacementInteractionOptions) {
  const { svg, keyboard } = options
  let snapshot: PlacementSnapshot | undefined
  let pointer: PointerPlacement | undefined
  /** Where a mouse without a pressed button last was over the canvas, for a preview that changes under it. */
  let hover: Point | undefined
  let space = false
  let generation = 0
  let detached = false
  let suppressedClick: SuppressedClick | undefined
  let appearance: PlacementAppearance = { phase: 'idle' }
  const panPointers = new Set<number>()
  const show = (next: PlacementAppearance) => {
    const wasOwned = appearance.phase !== 'idle'
    appearance = next
    const isOwned = appearance.phase !== 'idle'
    if (wasOwned !== isOwned) options.onOwnershipChange?.(isOwned)
    options.setPointerActive?.(!!pointer)
    options.setAppearance(appearance)
  }
  const client = (event: PointerEvent) => ({ x: event.clientX, y: event.clientY })
  const onCanvas = options.isCanvasPoint ?? (point => isCanvasClientPoint(svg, point))
  const ownsTarget = (event: Event) => event.target === svg || svg.contains(event.target as Node)
  const consume = (event: Event) => { event.preventDefault(); event.stopImmediatePropagation() }
  const release = (current: PointerPlacement | undefined) => {
    if (current?.capture.hasPointerCapture(current.pointerId)) current.capture.releasePointerCapture(current.pointerId)
  }
  const showArmed = () => { hover = undefined; show(snapshot ? { phase: 'armed', preset: snapshot.preset } : { phase: 'idle' }) }
  const suppressGestureClick = (current: PointerPlacement) => {
    if (current.origin === 'palette') suppressedClick = { pointerId: current.pointerId, presetId: current.candidate.preset.id }
  }
  const clear = () => {
    const current = pointer
    clearTimeout(current?.hold)
    pointer = undefined
    snapshot = undefined
    hover = undefined
    show({ phase: 'idle' })
    release(current)
  }
  const cancel = () => {
    generation++
    if (pointer) suppressGestureClick(pointer)
    clear()
    options.onCancel?.()
  }
  const arm = (preset: PlacementItem) => {
    if (pointer || options.isBlocked()) return false
    generation++
    snapshot = createPlacementSnapshot(preset, options.getSettings())
    showArmed()
    return true
  }
  const candidateAt = (actual: Point): PlacementCandidate | undefined => {
    if (!snapshot || !onCanvas(actual)) return undefined
    try {
      let effective = actual
      if (pointer?.origin === 'palette' && pointer.pointerType === 'touch' && pointer.dragged) {
        const matrix = svg.getScreenCTM()
        if (!matrix) return undefined
        const lifted = liftedTouchClientPoint(actual, placementSize(snapshot.preset).height, { x: matrix.c, y: matrix.d })
        if (!lifted) return undefined
        effective = lifted
      }
      const world = options.viewport?.clientToWorld(effective) ?? clientPointToWorld(svg, effective)
      return world ? placementCandidate(snapshot, world) : undefined
    } catch { return undefined }
  }
  const previewAt = (actual: Point) => {
    if (!snapshot) return
    const candidate = candidateAt(actual)
    const phase = pointer ? pointer.origin === 'canvas' ? 'placing' : pointer.dragged ? 'drag' : 'pending-drag' : 'armed'
    show({ phase, preset: snapshot.preset,
      ...(!candidate ? {} : isKeySet(snapshot.preset) ? { previewPosition: candidate.position }
        : { previewKey: createKeyFromPalettePreset(snapshot.preset, 'placement-preview', candidate.position) }),
      ...(candidate?.snappedCorner ? { snappedCorner: candidate.snappedCorner } : {}) })
  }
  /** Changes what is being placed, keeping the snap of the session; nothing when no placement is waiting. */
  const update = (item: PlacementItem) => {
    if (pointer) pointer.candidate = { ...pointer.candidate, preset: item }
    if (!snapshot) return
    snapshot = { ...snapshot, preset: item }
    const at = pointer ? pointer.origin === 'canvas' || pointer.dragged ? pointer.currentClient : undefined : hover
    if (at) previewAt(at)
    else show({ ...appearance, preset: item })
  }
  const discardTouchIntent = () => {
    const current = pointer
    if (!current) return
    clearTimeout(current.hold)
    pointer = undefined
    suppressGestureClick(current)
    release(current)
    // Pending native scroll never replaced an already armed preset.
    showArmed()
    options.onCancel?.()
  }
  const startTouchDrag = (current: PointerPlacement) => {
    current.touchIntent = 'drag'
    current.dragged = true
    generation++
    snapshot = current.candidate
    try { current.capture.setPointerCapture(current.pointerId) } catch { cancel(); return }
    ;(current.capture as HTMLButtonElement).focus({ preventScroll: true })
    previewAt(current.currentClient)
  }
  const beginPalettePointer = (preset: PlacementItem, event: PointerEvent, button: HTMLButtonElement) => {
    if (event.button !== 0 || event.isPrimary === false || pointer || options.isBlocked()) return
    suppressedClick = undefined
    const candidate = createPlacementSnapshot(preset, options.getSettings())
    const rect = svg.getBoundingClientRect()
    const canvasDirection = rect.top + rect.height / 2 >= event.clientY ? 1 : -1
    pointer = { pointerId: event.pointerId, pointerType: event.pointerType,
      startClient: client(event), capture: button, origin: 'palette', candidate, canvasDirection,
      currentClient: client(event),
      dragged: false, thresholdExceeded: false, touchIntent: 'pending' }
    if (event.pointerType === 'touch') {
      // Let native pan-x arbitrate scroll. No explicit capture, arm or
      // preventDefault while the user's direction is still undecided.
      button.focus({ preventScroll: true })
      showArmed()
      if (isKeySet(preset)) {
        const current = pointer
        current.hold = setTimeout(() => {
          if (pointer !== current || options.isBlocked()) return
          current.held = true
          startTouchDrag(current)
        }, TOUCH_SET_HOLD_MS)
      }
      return
    }
    generation++
    snapshot = candidate
    try { button.setPointerCapture(event.pointerId) } catch { cancel(); return }
    event.preventDefault()
    button.focus({ preventScroll: true })
    show({ phase: 'pending-drag', preset: snapshot.preset })
  }
  const presetClick = (preset: PlacementItem, detail: number, pointerId?: number) => {
    const fromGesture = detail !== 0 && suppressedClick?.presetId === preset.id
      && (pointerId === undefined || pointerId === suppressedClick.pointerId)
    if (fromGesture) { suppressedClick = undefined; return }
    suppressedClick = undefined
    arm(preset)
  }
  const down = (event: PointerEvent) => {
    // A new independent pointer action must never inherit the previous gesture's
    // click suppression, including when a cancelled scroll emitted no click.
    if (!pointer && event.isPrimary !== false) suppressedClick = undefined
    if (!snapshot && !pointer) return
    if (!ownsTarget(event)) return
    if (pointer) { consume(event); return }
    const panIntent = event.pointerType === 'mouse' && (event.button === 1 || (event.button === 0 && space))
    if (panIntent) {
      panPointers.add(event.pointerId)
      showArmed()
      return
    }
    consume(event)
    if (!snapshot || event.button !== 0 || event.isPrimary === false || options.isBlocked() || panPointers.size > 0) return
    pointer = { pointerId: event.pointerId, pointerType: event.pointerType, startClient: client(event),
      capture: svg, origin: 'canvas', candidate: snapshot, canvasDirection: 1,
      currentClient: client(event),
      dragged: false, thresholdExceeded: false, touchIntent: 'pending' }
    try { svg.setPointerCapture(event.pointerId) } catch { cancel(); return }
    svg.focus({ preventScroll: true })
    previewAt(client(event))
  }
  const updatePaletteIntent = (event: PointerEvent) => {
    const current = pointer
    if (!current || current.origin !== 'palette' || (current.dragged && !current.held)) return
    current.thresholdExceeded ||= hasReachedMoveThreshold(current.startClient, client(event), current.pointerType)
    if (current.pointerType !== 'touch') { current.dragged = current.thresholdExceeded; return }
    if (current.held || current.touchIntent === 'scroll') return
    if (isKeySet(current.candidate.preset)) {
      if (current.thresholdExceeded) { clearTimeout(current.hold); current.touchIntent = 'scroll' }
      return
    }
    current.touchIntent = touchPaletteIntent(current.startClient, client(event), current.canvasDirection)
    if (current.touchIntent === 'drag') startTouchDrag(current)
  }
  const move = (event: PointerEvent) => {
    if ((!snapshot && !pointer) || panPointers.has(event.pointerId)) return
    if (!pointer) {
      if (ownsTarget(event)) { hover = client(event); previewAt(hover); consume(event) }
      return
    }
    if (event.pointerId !== pointer.pointerId) return
    pointer.currentClient = client(event)
    updatePaletteIntent(event)
    if (!pointer) return
    if (pointer.origin === 'palette' && pointer.pointerType === 'touch' && !pointer.dragged) return
    if (pointer.origin === 'canvas' || pointer.dragged) previewAt(pointer.currentClient)
    consume(event)
  }
  const up = (event: PointerEvent) => {
    if (panPointers.delete(event.pointerId)) return
    if (!pointer || event.pointerId !== pointer.pointerId) return
    pointer.currentClient = client(event)
    updatePaletteIntent(event)
    if (!pointer) return
    const current = pointer
    clearTimeout(current.hold)
    // Held and lifted where it was: a slow tap.
    if (current.held && !current.thresholdExceeded) current.dragged = false
    if (current.origin === 'palette' && current.pointerType === 'touch' && !current.dragged) {
      if (current.thresholdExceeded) { discardTouchIntent(); return }
      generation++
      snapshot = current.candidate
    }
    if (!snapshot) { discardTouchIntent(); return }
    suppressGestureClick(current)
    if (current.origin === 'palette' && !current.dragged) {
      pointer = undefined
      release(current)
      showArmed()
      svg.focus({ preventScroll: true })
      // Keep pointerup visible to the Editor's draft-intent cleanup; the later
      // synthetic click is rejected by its gesture identity, not propagation.
      event.preventDefault()
      return
    }
    const finalSnapshot = snapshot
    const position = candidateAt(current.currentClient)?.position
    const completedGeneration = ++generation
    clear()
    // SVG pointerup capture guards clear before the single Document transaction.
    event.preventDefault()
    if (position) queueMicrotask(() => {
      if (!detached && generation === completedGeneration) options.commit(finalSnapshot.preset, position)
    })
    else options.onCancel?.()
  }
  const cancelPointer = (event: PointerEvent) => {
    panPointers.delete(event.pointerId)
    if (event.pointerId !== pointer?.pointerId) return
    if (pointer.origin === 'palette' && pointer.pointerType === 'touch' && !pointer.dragged) {
      discardTouchIntent()
      return
    }
    cancel()
    // Root/window listeners still need the terminal pointer event to clear
    // draft-navigation intent; placement never started their geometry gestures.
    event.preventDefault()
  }
  const leave = () => { if (snapshot && !pointer) showArmed() }
  const keydown = (event: KeyboardEvent) => {
    if (options.isBlocked()) return
    if (event.code === 'Space' && !event.ctrlKey && !event.metaKey && !event.altKey && !isKeyboardControl(event.target)) space = true
    if (event.code === 'Escape' && (snapshot || pointer) && (options.isEditorFocused?.() ?? true)) { cancel(); consume(event) }
  }
  const keyup = (event: KeyboardEvent) => { if (event.code === 'Space') space = false }
  const blur = () => { space = false; panPointers.clear(); cancel() }
  keyboard.addEventListener('pointerdown', down, true)
  keyboard.addEventListener('pointermove', move, true)
  keyboard.addEventListener('pointerup', up, true)
  keyboard.addEventListener('pointercancel', cancelPointer, true)
  keyboard.addEventListener('lostpointercapture', cancelPointer, true)
  keyboard.addEventListener('keydown', keydown, true)
  keyboard.addEventListener('keyup', keyup, true)
  keyboard.addEventListener('blur', blur)
  svg.addEventListener('pointerleave', leave)
  return {
    arm, update, beginPalettePointer, presetClick, cancel,
    getAppearance: () => appearance,
    isActive: () => snapshot !== undefined || pointer !== undefined,
    isPointerActive: () => pointer !== undefined,
    isTouchDragging: () => pointer?.held === true,
    detach: () => {
      detached = true
      cancel()
      keyboard.removeEventListener('pointerdown', down, true)
      keyboard.removeEventListener('pointermove', move, true)
      keyboard.removeEventListener('pointerup', up, true)
      keyboard.removeEventListener('pointercancel', cancelPointer, true)
      keyboard.removeEventListener('lostpointercapture', cancelPointer, true)
      keyboard.removeEventListener('keydown', keydown, true)
      keyboard.removeEventListener('keyup', keyup, true)
      keyboard.removeEventListener('blur', blur)
      svg.removeEventListener('pointerleave', leave)
    },
  }
}
