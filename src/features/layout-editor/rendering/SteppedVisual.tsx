import type { SteppedVisual as SteppedVisualModel } from '../../../core/rendering/types'
import { silhouettePath } from './silhouettePath'

const translate = (offset: { x: number; y: number }) => 'translate(' + offset.x + ' ' + offset.y + ')'

export function SteppedVisual({ visual }: { visual: SteppedVisualModel }) {
  return <>
    <path data-stepped-lower="" d={silhouettePath(visual.lowerShape)} fill={visual.lowerColor} />
    {visual.stepWall && <path data-stepped-wall="" d={silhouettePath(visual.stepWall.shape)}
      fill={visual.stepWall.color} transform={translate(visual.stepWall.offset)} />}
    <path data-stepped-upper="" d={silhouettePath(visual.upperShape)} fill={visual.upperColor} />
  </>
}
