import type { JewelKeyVisualModel } from '../../../core/rendering/types'
import { silhouettePath } from './silhouettePath'
import { SteppedVisual } from './SteppedVisual'

export function JewelKeyVisual({ visual, stoneId, glossId, specularId, rimId }: {
  visual: JewelKeyVisualModel
  stoneId: string
  glossId: string
  specularId: string
  rimId: string
}) {
  return <g data-key-style="jewel">
    <path d={silhouettePath(visual.outer)} fill={visual.baseColor.value} />
    {visual.outerOutline && <path data-jewel-outer-outline="" d={silhouettePath(visual.outerOutline.shape)}
      fill="none" stroke={visual.outerOutline.color} strokeWidth={visual.outerOutline.width}
      strokeOpacity={visual.outerOutline.opacity} strokeLinejoin="round" />}
    {visual.stepped && <SteppedVisual visual={visual.stepped} />}
    <path d={silhouettePath(visual.top)} fill={visual.topColor} />
    <path d={silhouettePath(visual.rim.silhouette)} fill="none" stroke={visual.rim.lighting ? 'url(#' + rimId + ')' : visual.rim.color} strokeWidth={visual.rim.width} />
    <ellipse cx={visual.stone.center.x} cy={visual.stone.center.y} rx={visual.stone.radiusX} ry={visual.stone.radiusY}
      fill={'url(#' + stoneId + ')'} />
    {visual.stone.gloss && <ellipse data-jewel-gloss="" cx={visual.stone.gloss.center.x} cy={visual.stone.gloss.center.y}
      rx={visual.stone.gloss.radiusX} ry={visual.stone.gloss.radiusY} fill={visual.stone.gloss.surface ? 'url(#' + glossId + ')' : visual.stone.gloss.color}
      fillOpacity={visual.stone.gloss.surface ? undefined : visual.stone.gloss.opacity}
      transform={visual.stone.gloss.orientation === undefined ? undefined
        : 'rotate(' + visual.stone.gloss.orientation + ' ' + visual.stone.gloss.center.x + ' ' + visual.stone.gloss.center.y + ')'} />}
    {visual.stone.specular && <ellipse data-jewel-specular="" cx={visual.stone.specular.center.x}
      cy={visual.stone.specular.center.y} rx={visual.stone.specular.radiusX} ry={visual.stone.specular.radiusY}
      fill={visual.stone.specular.surface ? 'url(#' + specularId + ')' : visual.stone.specular.color}
      fillOpacity={visual.stone.specular.surface ? undefined : visual.stone.specular.opacity}
      transform={visual.stone.specular.orientation === undefined ? undefined
        : 'rotate(' + visual.stone.specular.orientation + ' ' + visual.stone.specular.center.x + ' ' + visual.stone.specular.center.y + ')'} />}
  </g>
}
