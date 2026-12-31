import type { TextPixels } from '../../../core/rendering/textBaseline'
import type { KeyVisualModel } from '../../../core/rendering/types'
import { JewelKeyVisual } from './JewelKeyVisual'
import { StandardKeyVisual } from './StandardKeyVisual'
import { LegendVisual } from './LegendVisual'
import { resourceId } from './resourceId'

export function KeyVisual({ visual, resourceNamespace, layer, textPixels }: {
  visual: KeyVisualModel; resourceNamespace: string; layer: 'body' | 'legends'; textPixels?: TextPixels
}) {
  return <g data-key-id={visual.id} transform={'translate(' + visual.position.x + ' ' + visual.position.y + ') rotate(' + visual.rotation + ')'}>
    {layer === 'legends' ? visual.legends.map(legend => <LegendVisual key={legend.position} visual={legend} textPixels={textPixels} />)
      : visual.body.kind === 'standard'
        ? <StandardKeyVisual visual={visual.body} surfaceId={resourceId(resourceNamespace, visual.id, 'concavity')} />
        : <JewelKeyVisual visual={visual.body} stoneId={resourceId(resourceNamespace, visual.id, 'stone')}
          glossId={resourceId(resourceNamespace, visual.id, 'stone-gloss')}
          specularId={resourceId(resourceNamespace, visual.id, 'stone-specular')}
          rimId={resourceId(resourceNamespace, visual.id, 'gold-rim')} />}
  </g>
}
