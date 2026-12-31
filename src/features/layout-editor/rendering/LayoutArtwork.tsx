import type { ReactNode } from 'react'
import type { LayoutVisualModel } from '../../../core/rendering/types'
import { CaseVisual } from './CaseVisual'
import { GroupVisual } from './GroupVisual'
import { KeyVisual } from './KeyVisual'
import { SvgDefs } from './SvgDefs'

/** Caller owns SVG root/background and supplies a unique namespace per artwork instance. */
export function LayoutArtwork({ visual, resourceNamespace, onCases }: {
  visual: LayoutVisualModel
  resourceNamespace: string
  /** Drawn over the cases and below all else. */
  onCases?: ReactNode
}) {
  return <g>
    <SvgDefs visual={visual} resourceNamespace={resourceNamespace} />
    {visual.cases && visual.cases.length > 0 && <g data-layer="cases">{visual.cases.map((item, index) => <CaseVisual key={index} visual={item} />)}</g>}
    {onCases}
    {visual.groups.length > 0 && <g data-layer="group-backgrounds">{visual.groups.map(group =>
      <GroupVisual key={group.groupId} visual={group} layer="background" />)}</g>}
    <g data-layer="bodies">{visual.keys.map(key => <KeyVisual key={key.id} visual={key} resourceNamespace={resourceNamespace} layer="body" />)}</g>
    {visual.groups.length > 0 && <g data-layer="groups">{visual.groups.map(group =>
      <GroupVisual key={group.groupId} visual={group} layer="foreground" />)}</g>}
    <g data-layer="legends">{visual.keys.map(key => <KeyVisual key={key.id} visual={key} resourceNamespace={resourceNamespace} layer="legends" />)}</g>
  </g>
}
