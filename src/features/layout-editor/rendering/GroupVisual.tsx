import { hangingBaselineShift } from '../../../core/rendering/textBaseline'
import type { TextPixels } from '../../../core/rendering/textBaseline'
import type { GroupVisual as GroupVisualModel } from '../../../core/rendering/types'

export function GroupVisual({ visual, layer, textPixels }: {
  visual: GroupVisualModel
  layer: 'background' | 'foreground'
  textPixels?: TextPixels
}) {
  const { bounds } = visual
  if (layer === 'background') return <g data-group-id={visual.groupId}>
    <rect data-group-background="" x={bounds.x} y={bounds.y} width={bounds.width} height={bounds.height}
      rx={bounds.radius} ry={bounds.radius} fill={visual.fill} />
  </g>
  return <g data-group-id={visual.groupId}>
    <rect data-group-stroke="" x={bounds.x} y={bounds.y} width={bounds.width} height={bounds.height}
      rx={bounds.radius} ry={bounds.radius} fill="none" stroke={visual.stroke}
      strokeWidth={visual.strokeWidth} strokeOpacity={visual.strokeOpacity} />
    {visual.label && <GroupLabel label={visual.label} textPixels={textPixels} />}
  </g>
}

function GroupLabel({ label, textPixels }: { label: NonNullable<GroupVisualModel['label']>; textPixels?: TextPixels }) {
  // Without ligatures: that of fi and of fl is empty in Pixel, and "Modifiers" lost two letters.
  return <text data-group-name="" x={label.x} y={label.y + hangingBaselineShift(label.fontMetrics, label.fontSize, textPixels)}
    fill={label.color} fontSize={label.fontSize} fontFamily={label.fontFamily}
    fontWeight={label.fontWeight} fontStyle={label.fontStyle}
    textAnchor={label.textAnchor}
    xmlSpace="preserve" style={{ whiteSpace: 'pre', fontVariantLigatures: 'none' }}>{label.text}</text>
}
