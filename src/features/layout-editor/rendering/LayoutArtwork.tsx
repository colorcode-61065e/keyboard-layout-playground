import type { LayoutVisualModel } from '../../../core/rendering/types'
import { KeyVisual } from './KeyVisual'
import { SvgDefs } from './SvgDefs'

/** Caller owns SVG root/background and supplies a unique namespace per artwork instance. */
export function LayoutArtwork({ visual, resourceNamespace }: { visual: LayoutVisualModel; resourceNamespace: string }) {
  return <g>
    <SvgDefs visual={visual} resourceNamespace={resourceNamespace} />
    <g data-layer="bodies">{visual.keys.map(key => <KeyVisual key={key.id} visual={key} resourceNamespace={resourceNamespace} layer="body" />)}</g>
    {/* Group overlay is intentionally deferred until padding/label placement is decided. */}
    <g data-layer="legends">{visual.keys.map(key => <KeyVisual key={key.id} visual={key} resourceNamespace={resourceNamespace} layer="legends" />)}</g>
  </g>
}
