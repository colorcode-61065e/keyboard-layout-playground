import type { ReactNode } from 'react'
import type { TextPixels } from '../../../core/rendering/textBaseline'
import type { PartLayer } from '../../../core/model/items'
import type { LayoutVisualModel } from '../../../core/rendering/types'
import { CaseVisual } from './CaseVisual'
import { GroupVisual } from './GroupVisual'
import { KeyVisual } from './KeyVisual'
import { PartVisual } from './PartVisual'
import { SvgDefs } from './SvgDefs'

/** Caller owns SVG root/background and supplies a unique namespace per artwork instance. */
export function LayoutArtwork({ visual, resourceNamespace, onCases, belowPlates, belowKeys, onKeys, belowParts, onParts, textPixels, ballGrain }: {
  visual: LayoutVisualModel
  resourceNamespace: string
  /** Drawn over the cases and below all else. */
  onCases?: ReactNode
  /** Drawn right below the parts that are below the keys. */
  belowPlates?: ReactNode
  /** Drawn over the cases and the plates of the groups, and below the keys. */
  belowKeys?: ReactNode
  /** Drawn over the keys, and below the names of the groups and the legends. */
  onKeys?: ReactNode
  /** Drawn over keys and legends, right below the parts that stand above the keys, and right over those. */
  belowParts?: ReactNode
  onParts?: ReactNode
  /** What it is drawn on, where that is known: the texts are then on the pixels where browsers put them (textBaseline.ts). */
  textPixels?: TextPixels
  /** How much of the grain of the balls shows, 0 to 1: all of it in an exported picture, by the zoom on the canvas (ballGrainAt), none in a thumbnail, which leaves it out. */
  ballGrain?: number
}) {
  const parts = (layer: PartLayer) => {
    const shown = visual.parts.filter(part => part.layer === layer)
    return shown.length > 0 && <g data-layer={'parts-' + layer}>{shown.map(part => <PartVisual key={part.id} visual={part} resourceNamespace={resourceNamespace} ballGrain={ballGrain} />)}</g>
  }
  return <g>
    <SvgDefs visual={visual} resourceNamespace={resourceNamespace} />
    {visual.cases && visual.cases.length > 0 && <g data-layer="cases">{visual.cases.map((item, index) => <CaseVisual key={index} visual={item} />)}</g>}
    {onCases}
    {visual.groups.length > 0 && <g data-layer="group-backgrounds">{visual.groups.map(group =>
      <GroupVisual key={group.groupId} visual={group} layer="background" />)}</g>}
    {belowPlates}
    {parts('below-keys')}
    {belowKeys}
    <g data-layer="bodies">{visual.keys.map(key => <KeyVisual key={key.id} visual={key} resourceNamespace={resourceNamespace} layer="body" />)}</g>
    {onKeys}
    {visual.groups.length > 0 && <g data-layer="groups">{visual.groups.map(group =>
      <GroupVisual key={group.groupId} visual={group} layer="foreground" textPixels={textPixels} />)}</g>}
    <g data-layer="legends">{visual.keys.map(key => <KeyVisual key={key.id} visual={key} resourceNamespace={resourceNamespace} layer="legends" textPixels={textPixels} />)}</g>
    {belowParts}
    {parts('above-keys')}
    {onParts}
  </g>
}
