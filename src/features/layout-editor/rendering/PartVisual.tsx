import type { PartVisualModel } from '../../../core/rendering/types'

/** Strokes of the drawn knob lie inside its radius, so that it measures what its diameter says. That of an outline runs on it. */
export function PartVisual({ visual }: { visual: PartVisualModel }) {
  const { look, radius, center } = visual
  const at = { cx: center.x, cy: center.y }
  if (look.kind === 'outline') return <g data-part-id={visual.id}>
    <circle data-part-outline="" {...at} r={radius} fill="none" stroke={look.color} strokeWidth={look.width} />
    <path data-part-center="" d={`M${center.x - look.markHalf} ${center.y}H${center.x + look.markHalf}M${center.x} ${center.y - look.markHalf}V${center.y + look.markHalf}`}
      fill="none" stroke={look.color} strokeWidth={look.width} />
  </g>
  return <g data-part-id={visual.id}>
    <circle {...at} r={radius - look.edgeWidth / 2} fill={look.sideColor} stroke={look.edgeColor} strokeWidth={look.edgeWidth} />
    <circle {...at} r={look.topRadius} fill={look.topColor} stroke={look.rimColor} strokeWidth={look.rimWidth} />
  </g>
}
