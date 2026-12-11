import type { GridSpacing } from '../../../core/model/layout'
import type { ViewBox } from '../../../core/viewport/types'
import { computeRenderedGridSpacing, gridColor } from '../../../core/viewport/grid'

/** Editing aid only: image export never draws it. `dots` marks grid intersections instead of drawing lines. */
export function GridLayer({ spacing, pixelsPerU, viewBox, background, patternId, dots = false }: {
  spacing: GridSpacing; pixelsPerU: number; viewBox: ViewBox; background: string; patternId: string; dots?: boolean
}) {
  const rendered = computeRenderedGridSpacing(spacing, pixelsPerU)
  return <g data-layer="grid" data-grid-multiplier={rendered.multiplier} data-grid-style={dots ? 'dots' : 'lines'} pointerEvents="none">
    {/* Open tile edges avoid duplicate seam strokes; overflow keeps the full 1px line or the whole dot. */}
    <defs><pattern id={patternId} x={0} y={0} width={rendered.x} height={rendered.y}
      patternUnits="userSpaceOnUse" overflow="visible">
      {dots
        ? <circle cx={0} cy={0} r={1.25 / pixelsPerU} fill={gridColor(background)} fillOpacity={.3} />
        : <path d={`M ${rendered.x} 0 H 0 V ${rendered.y}`} fill="none"
          stroke={gridColor(background)} strokeOpacity={.16} strokeWidth={1 / pixelsPerU} />}
    </pattern></defs>
    <rect {...viewBox} fill={`url(#${patternId})`} />
  </g>
}
