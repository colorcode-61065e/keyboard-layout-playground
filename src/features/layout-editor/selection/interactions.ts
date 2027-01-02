import { hitTestEditor } from '../../../core/editor/hitTest'
import type { EditorHitTarget, GroupUiHitArea } from '../../../core/editor/hitTest'
import type { SelectionState } from '../../../core/editor/selectionState'
import { layoutItems } from '../../../core/model/items'
import type { KeyboardLayout } from '../../../core/model/layout'
import { isKeyboardControl } from '../viewport/interactions'
import { clientPointToWorld } from '../viewport/svgCoordinates'
import { applySelectionTarget } from './selectionCommands'

export type HoverTarget = Exclude<EditorHitTarget, { readonly type: 'background' }> | undefined

interface Options {
  svg: SVGSVGElement
  keyboard: Window
  getLayout: () => KeyboardLayout
  getGroupAreas: () => readonly GroupUiHitArea[]
  getSelection: () => SelectionState
  setSelection: (selection: SelectionState) => void
  setHover: (hover: HoverTarget) => void
  isEditorFocused?: () => boolean
}

function hoverFromTarget(target: EditorHitTarget): HoverTarget {
  return target.type === 'background' ? undefined : target
}

/** Attaches after viewport ownership so a prevented pointerdown is known to be pan. */
export function attachEditorSelectionInteractions(options: Options) {
  const { svg, keyboard } = options
  const viewportPanPointers = new Set<number>()
  const targetAt = (event: PointerEvent) => {
    const world = clientPointToWorld(svg, { x: event.clientX, y: event.clientY })
    return world === undefined ? undefined : hitTestEditor(layoutItems(options.getLayout()), options.getGroupAreas(), world)
  }
  const down = (event: PointerEvent) => {
    if (event.defaultPrevented) {
      viewportPanPointers.add(event.pointerId)
      options.setHover(undefined)
      return
    }
    if (event.button !== 0 || event.isPrimary === false) return
    const target = targetAt(event)
    if (!target) return
    options.setSelection(applySelectionTarget(options.getLayout(), options.getSelection(), target, event.shiftKey))
    svg.focus({ preventScroll: true })
  }
  const move = (event: PointerEvent) => {
    if (viewportPanPointers.has(event.pointerId) || event.defaultPrevented) {
      options.setHover(undefined)
      return
    }
    if (event.pointerType === 'touch') {
      options.setHover(undefined)
      return
    }
    if ((event.pointerType === 'mouse' || event.pointerType === 'pen') && event.buttons === 0) {
      const target = targetAt(event)
      options.setHover(target === undefined ? undefined : hoverFromTarget(target))
    }
  }
  const finish = (event: PointerEvent) => { viewportPanPointers.delete(event.pointerId) }
  const leave = () => options.setHover(undefined)
  const keydown = (event: KeyboardEvent) => {
    if (event.code !== 'Escape' || event.defaultPrevented || isKeyboardControl(event.target)
      || !(options.isEditorFocused?.() ?? true)) return
    options.setSelection(applySelectionTarget(options.getLayout(), options.getSelection(), { type: 'background' }, false))
    options.setHover(undefined)
  }
  svg.addEventListener('pointerdown', down)
  svg.addEventListener('pointermove', move)
  svg.addEventListener('pointerup', finish)
  svg.addEventListener('pointercancel', finish)
  svg.addEventListener('lostpointercapture', finish)
  svg.addEventListener('pointerleave', leave)
  keyboard.addEventListener('keydown', keydown)
  return () => {
    svg.removeEventListener('pointerdown', down)
    svg.removeEventListener('pointermove', move)
    svg.removeEventListener('pointerup', finish)
    svg.removeEventListener('pointercancel', finish)
    svg.removeEventListener('lostpointercapture', finish)
    svg.removeEventListener('pointerleave', leave)
    keyboard.removeEventListener('keydown', keydown)
    viewportPanPointers.clear()
  }
}
