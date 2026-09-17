import type { Bounds } from '../../../core/geometry/rect'
import { DEFAULT_EDITOR_OVERLAY_TOKENS } from './selectionVisual'

export function MarqueeOverlay({ bounds, pixelsPerU }: { bounds?: Bounds; pixelsPerU: number }) {
  if (!bounds) return null
  const token = DEFAULT_EDITOR_OVERLAY_TOKENS.selection
  return <rect data-overlay-marquee="" pointerEvents="none" x={bounds.minX} y={bounds.minY}
    width={bounds.maxX - bounds.minX} height={bounds.maxY - bounds.minY}
    fill={token.color} fillOpacity={.08} stroke={token.color} strokeWidth={token.widthPx / pixelsPerU} />
}
