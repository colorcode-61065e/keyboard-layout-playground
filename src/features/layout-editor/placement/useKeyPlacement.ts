import { useCallback, useEffect, useRef, useState } from 'react'
import type { MouseEvent, PointerEvent, RefObject } from 'react'
import type { EditorSettings } from '../../../core/model/layout'
import type { Point } from '../../../core/model/geometry'
import type { PlacementItem } from '../palette/keySets'
import { attachPlacementInteractions } from './interactions'
import type { PlacementAppearance } from './interactions'
import type { LiveViewportBridge } from '../viewport/edgeAutoPan'

interface Options {
  readonly svgRef: RefObject<SVGSVGElement | null>
  readonly documentSession: object
  readonly getSettings: () => EditorSettings
  readonly isBlocked: () => boolean
  readonly commit: (preset: PlacementItem, position: Point) => boolean
  readonly onCancel?: () => void
  readonly onOwnershipChange?: (owned: boolean) => void
  readonly viewport?: LiveViewportBridge
}

export function useKeyPlacement({ svgRef, documentSession, getSettings, isBlocked, commit, onCancel,
  onOwnershipChange, viewport }: Options) {
  const [appearance, setAppearance] = useState<PlacementAppearance>({ phase: 'idle' })
  const [pointerActive, setPointerActive] = useState(false)
  const controller = useRef<ReturnType<typeof attachPlacementInteractions>>(undefined)
  const live = useRef({ getSettings, isBlocked, commit, onCancel, onOwnershipChange, viewport })
  useEffect(() => { live.current = { getSettings, isBlocked, commit, onCancel, onOwnershipChange, viewport } },
    [getSettings, isBlocked, commit, onCancel, onOwnershipChange, viewport])
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const current = attachPlacementInteractions({ svg, keyboard: window,
      getSettings: () => live.current.getSettings(), isBlocked: () => live.current.isBlocked(),
      commit: (preset, position) => live.current.commit(preset, position), setAppearance, setPointerActive,
      onCancel: () => live.current.onCancel?.(),
      onOwnershipChange: owned => live.current.onOwnershipChange?.(owned),
      viewport: live.current.viewport,
      isEditorFocused: () => {
        const container = svg.closest('.editor-viewport')
        return document.activeElement === svg || !!container?.contains(document.activeElement)
      } })
    controller.current = current
    return () => { current.detach(); controller.current = undefined }
  }, [svgRef, documentSession])
  const arm = useCallback((preset: PlacementItem) => controller.current?.arm(preset), [])
  const updateItem = useCallback((item: PlacementItem) => controller.current?.update(item), [])
  const beginPalettePointer = useCallback((preset: PlacementItem, event: PointerEvent<HTMLButtonElement>) => {
    controller.current?.beginPalettePointer(preset, event.nativeEvent, event.currentTarget)
  }, [])
  const handlePresetClick = useCallback((preset: PlacementItem, event: MouseEvent<HTMLButtonElement>) => {
    const native = event.nativeEvent
    controller.current?.presetClick(preset, event.detail, 'pointerId' in native ? Number(native.pointerId) : undefined)
  }, [])
  const cancel = useCallback(() => controller.current?.cancel(), [])
  const isActive = useCallback(() => controller.current?.isActive() ?? false, [])
  const isPointerActive = useCallback(() => controller.current?.isPointerActive() ?? false, [])
  const isTouchDragging = useCallback(() => controller.current?.isTouchDragging() ?? false, [])
  return { appearance, pointerActive, active: appearance.phase !== 'idle', isActive, isPointerActive, isTouchDragging, arm, updateItem, beginPalettePointer, handlePresetClick, cancel }
}
