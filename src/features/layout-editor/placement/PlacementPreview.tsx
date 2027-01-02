import { useMemo } from 'react'
import { createDefaultLayout } from '../../../core/model/defaults'
import type { Point } from '../../../core/model/geometry'
import type { Key, LayoutPart } from '../../../core/model/layout'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import { ballGrainAt } from '../../../core/rendering/partVisual'
import type { LegendFontRenderSpec } from '../../../core/rendering/types'
import { LayoutArtwork } from '../rendering/LayoutArtwork'
import { screenTextPixels } from '../rendering/textPixels'

/** A single key or part, or the keys of a set around `position`: moving a set only moves its drawing, however many keys it has. */
export function PlacementPreview({ previewKey, previewPart, setKeys, position, resourceNamespace, legendFont, pixelsPerU }: {
  previewKey?: Key
  previewPart?: LayoutPart
  setKeys?: readonly Key[]
  position?: Point
  resourceNamespace: string
  legendFont?: LegendFontRenderSpec
  /** CSS pixels to 1u. */
  pixelsPerU?: number
}) {
  const artwork = useMemo(() => {
    const keys = setKeys ?? (previewKey && [previewKey])
    if (!keys && !previewPart) return undefined
    const layout = createDefaultLayout({ name: 'Placement preview' })
    layout.keys = [...keys ?? []]
    if (previewPart) layout.parts = [previewPart]
    return <LayoutArtwork visual={computeLayoutVisual(layout, { legendFont })} resourceNamespace={resourceNamespace}
      textPixels={pixelsPerU === undefined ? undefined : screenTextPixels(pixelsPerU)} ballGrain={pixelsPerU === undefined ? undefined : ballGrainAt(pixelsPerU)} />
  }, [previewKey, previewPart, setKeys, legendFont, resourceNamespace, pixelsPerU])
  if (!artwork || (setKeys && !position)) return null
  return <g data-layer="placement-preview" pointerEvents="none" opacity={.7} aria-hidden="true"
    transform={setKeys && position ? `translate(${position.x} ${position.y})` : undefined}>
    {artwork}
  </g>
}
