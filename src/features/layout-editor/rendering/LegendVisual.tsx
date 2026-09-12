import type { LegendLayout } from '../../../core/rendering/types'

export function LegendVisual({ visual }: { visual: LegendLayout }) {
  return <text data-legend-position={visual.position} x={visual.x} textAnchor={visual.textAnchor}
    fill={visual.color.value} fontSize={visual.fontSize} fontFamily={visual.fontFamily}
    fontWeight={visual.fontWeight} fontStyle={visual.fontStyle} dominantBaseline="central"
    xmlSpace="preserve" style={{ whiteSpace: 'pre' }}>
    {visual.lines.map((line, i) => <tspan key={i} x={visual.x} y={line.centerY}>{line.text}</tspan>)}
  </text>
}
