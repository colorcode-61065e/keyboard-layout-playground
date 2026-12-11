import type { Point } from '../../../core/model/geometry'
import type { ViewportSizePx, ViewportState } from '../../../core/viewport/types'
import { panViewport, viewportPointToWorld, wheelZoomPixelsPerU, zoomViewportAtWorldPoint } from '../../../core/viewport/viewport'
import { clientPointToViewport } from './svgCoordinates'

interface PanSnapshot { pointerId: number; client: Point; state: ViewportState }
export type ViewportInteractionState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'mouse-pan'; readonly pointerId: number }
  | { readonly kind: 'touch-navigation-pending' }
  | { readonly kind: 'touch-pinch'; readonly pointerIds: readonly [number, number] }
  | { readonly kind: 'touch-pan'; readonly pointerId: number }
interface Options {
  svg: SVGSVGElement
  keyboard: Window
  getState: () => ViewportState
  getSize: () => ViewportSizePx
  setState: (state: ViewportState) => void
  setPanAppearance: (active: boolean, armed: boolean) => void
  setInteraction?: (interaction: ViewportInteractionState) => void
  onMousePanOwnershipChange?: (pointerId: number, owned: boolean) => boolean | void
  isBlocked?: () => boolean
  /** The "Move view" tool: the primary button of a mouse or pen pans. Touch is handled by touch navigation. */
  isPanTool?: () => boolean
}
/** Text entry and native controls keep their Space semantics, including editable ancestors. */
export function isKeyboardControl(target: EventTarget | null): boolean {
  return !!(target as Element | null)?.closest?.('input, textarea, select, button, a[href], [contenteditable]:not([contenteditable="false"]), [role="textbox"]')
}
/** Event ownership stays on one SVG; no model/history writes and no key hit testing. */
export function attachViewportInteractions({ svg, keyboard, getState, getSize, setState, setPanAppearance,
  setInteraction, onMousePanOwnershipChange, isBlocked, isPanTool }: Options) {
  let pan: PanSnapshot | undefined
  let space = false
  let inside = false
  const appearance = () => setPanAppearance(!!pan, space && inside)
  const finish = (cancel: boolean) => {
    if (!pan) return
    const snapshot = pan
    pan = undefined
    if (cancel) setState(snapshot.state)
    setInteraction?.({ kind: 'idle' })
    onMousePanOwnershipChange?.(snapshot.pointerId, false)
    if (svg.hasPointerCapture(snapshot.pointerId)) svg.releasePointerCapture(snapshot.pointerId)
    appearance()
  }
  const down = (event: PointerEvent) => {
    if (isBlocked?.()) return
    const toolPan = event.button === 0 && event.pointerType !== 'touch' && (isPanTool?.() ?? false)
    if (pan || (event.pointerType !== 'mouse' && !toolPan)
      || (!toolPan && event.button !== 1 && !(event.button === 0 && space))) return
    if (onMousePanOwnershipChange?.(event.pointerId, true) === false) return
    try {
      svg.setPointerCapture(event.pointerId)
    } catch {
      onMousePanOwnershipChange?.(event.pointerId, false)
      return
    }
    pan = { pointerId: event.pointerId, client: { x: event.clientX, y: event.clientY },
      state: getState() }
    setInteraction?.({ kind: 'mouse-pan', pointerId: event.pointerId })
    event.preventDefault()
    svg.focus({ preventScroll: true })
    appearance()
  }
  const move = (event: PointerEvent) => {
    if (!pan || event.pointerId !== pan.pointerId) return
    setState(panViewport(pan.state, { x: event.clientX - pan.client.x, y: event.clientY - pan.client.y }))
  }
  const up = (event: PointerEvent) => {
    if (event.pointerId !== pan?.pointerId) return
    move(event)
    finish(false)
  }
  const cancel = (event: PointerEvent) => { if (event.pointerId === pan?.pointerId) finish(true) }
  const wheel = (event: WheelEvent) => {
    if (isBlocked?.()) return
    if (pan || !event.cancelable || !Number.isFinite(event.deltaY) || event.deltaY === 0) return
    const point = clientPointToViewport(svg, { x: event.clientX, y: event.clientY }, getSize())
    if (!point) return
    const state = getState()
    const pixelsPerU = wheelZoomPixelsPerU(state.pixelsPerU, event.deltaY, event.deltaMode, getSize().height)
    if (pixelsPerU === state.pixelsPerU) return
    event.preventDefault()
    setState(zoomViewportAtWorldPoint(state, pixelsPerU, viewportPointToWorld(state, getSize(), point)))
  }
  const keydown = (event: KeyboardEvent) => {
    if (isBlocked?.()) return
    if (event.code !== 'Space' || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey
      || isKeyboardControl(event.target)) return
    space = true
    if (inside || event.target === svg) event.preventDefault()
    appearance()
  }
  const keyup = (event: KeyboardEvent) => {
    if (event.code !== 'Space') return
    space = false
    appearance()
  }
  const enter = () => { inside = true; appearance() }
  const leave = () => { inside = false; appearance() }
  const blur = () => { space = false; inside = false; finish(true); appearance() }
  const focusout = () => { space = false; finish(true); appearance() }
  const auxclick = (event: MouseEvent) => { if (event.button === 1) event.preventDefault() }
  svg.addEventListener('pointerdown', down)
  svg.addEventListener('pointermove', move)
  svg.addEventListener('pointerup', up)
  svg.addEventListener('pointercancel', cancel)
  svg.addEventListener('lostpointercapture', cancel)
  svg.addEventListener('pointerenter', enter)
  svg.addEventListener('pointerleave', leave)
  svg.addEventListener('blur', focusout)
  svg.addEventListener('auxclick', auxclick)
  svg.addEventListener('wheel', wheel, { passive: false })
  keyboard.addEventListener('keydown', keydown)
  keyboard.addEventListener('keyup', keyup)
  keyboard.addEventListener('blur', blur)
  const detach = () => {
    svg.removeEventListener('pointerdown', down)
    svg.removeEventListener('pointermove', move)
    svg.removeEventListener('pointerup', up)
    svg.removeEventListener('pointercancel', cancel)
    svg.removeEventListener('lostpointercapture', cancel)
    svg.removeEventListener('pointerenter', enter)
    svg.removeEventListener('pointerleave', leave)
    svg.removeEventListener('blur', focusout)
    svg.removeEventListener('auxclick', auxclick)
    svg.removeEventListener('wheel', wheel)
    keyboard.removeEventListener('keydown', keydown)
    keyboard.removeEventListener('keyup', keyup)
    keyboard.removeEventListener('blur', blur)
    if (pan && svg.hasPointerCapture(pan.pointerId)) svg.releasePointerCapture(pan.pointerId)
    if (pan) onMousePanOwnershipChange?.(pan.pointerId, false)
    setInteraction?.({ kind: 'idle' })
    setPanAppearance(false, false)
  }
  detach.cancel = () => {
    if (!pan) return false
    finish(true)
    return true
  }
  return detach
}

export type ViewportInteractionController = ReturnType<typeof attachViewportInteractions>
