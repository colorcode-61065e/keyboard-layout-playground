import { useMemo } from 'react'
import { createDefaultLayout } from '../../../core/model/defaults'
import type { Point } from '../../../core/model/geometry'
import type { Key } from '../../../core/model/layout'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import type { LegendFontRenderSpec } from '../../../core/rendering/types'
import { LayoutArtwork } from '../rendering/LayoutArtwork'

/** A single key, or the keys of a set around `position`: moving a set only moves its drawing, however many keys it has. */
export function PlacementPreview({ previewKey, setKeys, position, resourceNamespace, legendFont }: {
  previewKey?: Key
  setKeys?: readonly Key[]
  position?: Point
  resourceNamespace: string
  legendFont?: LegendFontRenderSpec
}) {
  const artwork = useMemo(() => {
    const keys = setKeys ?? (previewKey && [previewKey])
    if (!keys) return undefined
    const layout = createDefaultLayout({ name: 'Placement preview' })
    layout.keys = [...keys]
    return <LayoutArtwork visual={computeLayoutVisual(layout, { legendFont })} resourceNamespace={resourceNamespace} />
  }, [previewKey, setKeys, legendFont, resourceNamespace])
  if (!artwork || (setKeys && !position)) return null
  return <g data-layer="placement-preview" pointerEvents="none" opacity={.7} aria-hidden="true"
    transform={setKeys && position ? `translate(${position.x} ${position.y})` : undefined}>
    {artwork}
  </g>
}
