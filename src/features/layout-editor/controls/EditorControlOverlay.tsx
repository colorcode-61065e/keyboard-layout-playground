import { DEFAULT_EDITOR_CONTROL_TOKENS as T } from './tokens'
import type { EditorControlTarget, EditorControlVisualModel } from './types'
import { sameControlTarget } from './controlVisual'

export function EditorControlOverlay({ visual, activeTarget, invalid = false }: {
  visual: EditorControlVisualModel
  activeTarget?: EditorControlTarget
  invalid?: boolean
}) {
  const activeColor = invalid ? T.invalidColor : T.color
  return <g data-layer="editor-control-overlay" data-transform-mode={visual.mode} pointerEvents="none">
    <g data-layer="rotation-controls">{visual.rotationControls.map(control => {
      const active = sameControlTarget(control.target, activeTarget)
      const color = active ? activeColor : T.color
      const key = control.target.scope + '-' + (control.target.keyId ?? 'selection')
      return <g key={key} data-control-rotation={key} data-control-active={active || undefined}>
        <line x1={control.frameTopCenter.x} y1={control.frameTopCenter.y}
          x2={control.handlePosition.x} y2={control.handlePosition.y}
          stroke={color} strokeWidth={control.guideWidth} />
        <circle data-control-pivot="" cx={control.pivot.x} cy={control.pivot.y}
          r={control.pivotSize / 2} fill={T.fill} stroke={T.color} strokeWidth={control.guideWidth} />
        <line x1={control.pivot.x - control.pivotSize / 2} y1={control.pivot.y}
          x2={control.pivot.x + control.pivotSize / 2} y2={control.pivot.y}
          stroke={T.color} strokeWidth={control.guideWidth} />
        <line x1={control.pivot.x} y1={control.pivot.y - control.pivotSize / 2}
          x2={control.pivot.x} y2={control.pivot.y + control.pivotSize / 2}
          stroke={T.color} strokeWidth={control.guideWidth} />
        <circle data-control-rotation-handle="" cx={control.handlePosition.x} cy={control.handlePosition.y}
          r={control.handleSize / 2} fill={T.fill} stroke={color} strokeWidth={control.guideWidth * 1.5} />
      </g>
    })}</g>
    <g data-layer="resize-controls">{visual.resizeHandles.map(handle => {
      const active = sameControlTarget(handle.target, activeTarget)
      return <rect key={handle.target.handle} data-control-resize-handle={handle.target.handle}
        data-control-active={active || undefined} data-control-invalid={active && invalid || undefined}
        x={handle.position.x - handle.size / 2} y={handle.position.y - handle.size / 2}
        width={handle.size} height={handle.size} fill={T.fill}
        stroke={active ? activeColor : T.color} strokeWidth={handle.guideWidth} />
    })}</g>
  </g>
}
