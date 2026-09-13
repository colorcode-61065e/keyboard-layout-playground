import type { StandardKeyVisualModel, StandardTopVisual } from '../../../core/rendering/types'
import { silhouettePath } from './silhouettePath'
import { SteppedVisual } from './SteppedVisual'

function TopShape({ top, fill, transform, marker }: {
  top: StandardTopVisual
  fill: string
  transform?: string
  marker?: 'raised-highlight' | 'top-highlight' | 'raised-wall' | 'lck-concavity'
}) {
  const data = marker === 'raised-highlight' ? { 'data-raised-highlight': '' }
    : marker === 'top-highlight' ? { 'data-top-highlight': '' }
    : marker === 'raised-wall' ? { 'data-raised-wall': '' }
      : marker === 'lck-concavity' ? { 'data-lck-concavity': '' } : {}
  if (top.kind === 'circle') return <circle {...data} cx={top.center.x} cy={top.center.y} r={top.radius} fill={fill} transform={transform} />
  if (top.kind === 'capsule') return <rect {...data} x={top.bounds.minX} y={top.bounds.minY}
    width={top.bounds.maxX - top.bounds.minX} height={top.bounds.maxY - top.bounds.minY}
    rx={top.radius} ry={top.radius} fill={fill} transform={transform} />
  return <path {...data} d={silhouettePath(top.silhouette)} fill={fill} transform={transform} />
}
const translate = (offset: { x: number; y: number }) => 'translate(' + offset.x + ' ' + offset.y + ')'

export function StandardKeyVisual({ visual, surfaceId }: { visual: StandardKeyVisualModel; surfaceId: string }) {
  const outerPath = silhouettePath(visual.outer)
  const bodyFace = visual.relief?.kind === 'raised' ? visual.relief : undefined
  const highlight = bodyFace?.highlight ?? visual.topHighlight
  const base = visual.baseRelief
  const concave = visual.relief?.kind === 'concave-spherical'
  return <g data-key-style="standard">
    {base.kind === 'offset' ? <>
      <path data-base-highlight="" d={outerPath} fill={base.highlightColor}
        transform={translate(base.highlightOffset)} />
      <path data-base-shadow="" d={outerPath} fill={base.shadowColor}
        transform={translate(base.shadowOffset)} />
    </> : <path data-base-thickness="" d={silhouettePath(base.thicknessShape)} fill={base.shadowColor}
      transform={translate(base.offset)} />}
    <path d={base.kind === 'lower-wall' ? silhouettePath(base.faceShape) : outerPath} fill={visual.baseColor} />
    {outerPath && <path data-base-outline="" d={outerPath} fill="none" stroke={visual.baseOutline.color}
      strokeWidth={visual.baseOutline.width} strokeOpacity={visual.baseOutline.opacity} strokeLinejoin="round" />}
    {visual.stepped && <SteppedVisual visual={visual.stepped} />}
    {bodyFace && <TopShape top={bodyFace.bodyShape} fill={bodyFace.wallColor} marker="raised-wall" />}
    {highlight && <TopShape top={highlight.shape} fill={highlight.color}
      transform={translate(highlight.offset)} marker={bodyFace ? 'raised-highlight' : 'top-highlight'} />}
    <TopShape top={bodyFace ? bodyFace.faceShape : visual.top} fill={concave ? 'url(#' + surfaceId + ')' : bodyFace ? bodyFace.faceColor : visual.topColor.value}
      marker={concave ? 'lck-concavity' : undefined} />
  </g>
}
