import type { PartVisualModel, PlatePartVisual, RoundPartVisual } from '../../../core/rendering/types'
import { LITERAL_TEXT } from './literalText'

/** What is drawn of a part in one layer. */
export function PartVisual({ visual }: { visual: PartVisualModel }) {
  return visual.shape === 'round' ? <RoundPart visual={visual} /> : <PlatePart visual={visual} />
}

/** Strokes of the drawn knob lie inside its radius, so that it measures what its diameter says. That of an outline runs on it. */
function RoundPart({ visual }: { visual: RoundPartVisual }) {
  const { look, radius, center } = visual
  const at = { cx: center.x, cy: center.y }
  if (look.kind === 'outline') return <g data-part-id={visual.id}>
    <circle data-part-outline="" {...at} r={radius} fill="none" stroke={look.color} strokeWidth={look.width} />
    <path data-part-center="" d={`M${center.x - look.markHalf} ${center.y}H${center.x + look.markHalf}M${center.x} ${center.y - look.markHalf}V${center.y + look.markHalf}`}
      fill="none" stroke={look.color} strokeWidth={look.width} />
  </g>
  if (look.kind === 'ball') return <g data-part-id={visual.id}>
    <circle data-part-ball="" {...at} r={radius - look.edgeWidth / 2} fill={look.color} stroke={look.edgeColor} strokeWidth={look.edgeWidth} />
    {[look.lit, look.gloss].map((spot, index) => <circle key={index} cx={spot.center.x} cy={spot.center.y} r={spot.radius} fill={spot.color} />)}
  </g>
  return <g data-part-id={visual.id}>
    <circle {...at} r={radius - look.edgeWidth / 2} fill={look.sideColor} stroke={look.edgeColor} strokeWidth={look.edgeWidth} />
    <circle {...at} r={look.topRadius} fill={look.topColor} stroke={look.rimColor} strokeWidth={look.rimWidth} />
  </g>
}

/** The same with the base of a trackball and with a board: the strokes of a drawn one lie inside, those of an outline on its edge. */
function PlatePart({ visual }: { visual: PlatePartVisual }) {
  const { look, position, rotation, width, height, radius, port, label } = visual
  const outline = look.kind === 'outline', line = outline ? look.width : look.edgeWidth, inset = outline ? 0 : line / 2
  const stroke = { stroke: outline ? look.color : look.edgeColor, strokeWidth: line }
  return <g data-part-id={visual.id} transform={`translate(${position.x} ${position.y}) rotate(${rotation})`}>
    <rect data-part-plate="" x={inset} y={inset} width={width - 2 * inset} height={height - 2 * inset} rx={radius - inset}
      fill={outline ? 'none' : look.fill} {...stroke} />
    {port && <rect data-part-port="" x={port.minX} y={port.minY + inset} width={port.maxX - port.minX} height={port.maxY - port.minY - inset} rx={port.radius}
      fill={port.fill ?? 'none'} stroke={port.edgeColor} strokeWidth={port.edgeWidth} />}
    {label && <text data-part-label="" x={label.x} y={label.y} fill={label.color} fontSize={label.fontSize} fontFamily={label.font.fontFamily}
      fontWeight={label.font.fontWeight} fontStyle={label.font.fontStyle} textAnchor="middle" {...LITERAL_TEXT}>{label.text}</text>}
  </g>
}
