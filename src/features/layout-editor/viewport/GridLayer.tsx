import type { GridSpacing } from '../../../core/model/layout'
import type { ViewBox } from '../../../core/viewport/types'
import { computeRenderedGridSpacing, gridDotRadiusPx, gridDotStyle } from '../../../core/viewport/grid'

/**
 * Editing aid only: image export never draws it. A dot at each grid intersection, drawn the same in the
 * Playground, the TOML editor's preview and the guide's figures: as dark on any background, and as large to the eye
 * on any screen.
 */
export function GridLayer({ spacing, pixelsPerU, viewBox, background, patternId }: {
  spacing: GridSpacing; pixelsPerU: number; viewBox: ViewBox; background: string; patternId: string
}) {
  const rendered = computeRenderedGridSpacing(spacing, pixelsPerU)
  const dot = gridDotStyle(background)
  const radius = gridDotRadiusPx(typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1)
  return <g data-layer="grid" data-grid-multiplier={rendered.multiplier} data-grid-style="dots" pointerEvents="none">
    {/* Overflow keeps the whole dot at the tile's corner. */}
    <defs><pattern id={patternId} x={0} y={0} width={rendered.x} height={rendered.y}
      patternUnits="userSpaceOnUse" overflow="visible">
      <circle cx={0} cy={0} r={radius / pixelsPerU} fill={dot.color} fillOpacity={dot.opacity} />
    </pattern></defs>
    <rect {...viewBox} fill={`url(#${patternId})`} />
  </g>
}
