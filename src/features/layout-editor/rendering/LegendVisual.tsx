import { centralBaselineShift } from '../../../core/rendering/textBaseline'
import type { TextPixels } from '../../../core/rendering/textBaseline'
import type { LegendLayout } from '../../../core/rendering/types'
import { LITERAL_TEXT } from './literalText'

export function LegendVisual({ visual, textPixels }: { visual: LegendLayout; textPixels?: TextPixels }) {
  const shift = centralBaselineShift(visual.fontMetrics, visual.fontSize, textPixels)
  return <text data-legend-position={visual.position} x={visual.x} textAnchor={visual.textAnchor}
    fill={visual.color.value} fontSize={visual.fontSize} fontFamily={visual.fontFamily}
    fontWeight={visual.fontWeight} fontStyle={visual.fontStyle}
    {...LITERAL_TEXT}>
    {visual.lines.map((line, i) => <tspan key={i} x={visual.x} y={line.centerY} dy={shift}>{line.text}</tspan>)}
  </text>
}
