import { useMemo } from 'react'
import { createDefaultLayout } from '../../../core/model/defaults'
import type { Key } from '../../../core/model/layout'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import type { LegendFontRenderSpec } from '../../../core/rendering/types'
import { LayoutArtwork } from '../rendering/LayoutArtwork'

export function PlacementPreview({ previewKey, resourceNamespace, legendFont }: {
  previewKey?: Key
  resourceNamespace: string
  legendFont?: LegendFontRenderSpec
}) {
  const visual = useMemo(() => {
    if (!previewKey) return undefined
    const layout = createDefaultLayout({ name: 'Placement preview' })
    layout.keys = [previewKey]
    return computeLayoutVisual(layout, { legendFont })
  }, [previewKey, legendFont])
  if (!visual) return null
  return <g data-layer="placement-preview" pointerEvents="none" opacity={.7} aria-hidden="true">
    <LayoutArtwork visual={visual} resourceNamespace={resourceNamespace} />
  </g>
}
