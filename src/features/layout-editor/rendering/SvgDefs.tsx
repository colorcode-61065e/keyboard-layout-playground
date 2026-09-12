import { Fragment } from 'react'
import type { LayoutVisualModel, SurfaceVisual } from '../../../core/rendering/types'
import { resourceId } from './resourceId'

function SurfaceGradient({ surface, id }: { surface: SurfaceVisual; id: string }) {
  const stops = surface.stops.map((stop, i) => <stop key={i} offset={stop.offset} stopColor={stop.color}
    stopOpacity={stop.opacity} />)
  return surface.kind === 'spherical'
    ? <radialGradient id={id} cx={surface.center.x} cy={surface.center.y} r={surface.radius}>{stops}</radialGradient>
    : <linearGradient id={id} x1={0} y1={0} x2={0} y2={1}>{stops}</linearGradient>
}
function DirectionalGradient({ id, start, end, stops }: {
  id: string
  start: { x: number; y: number }
  end: { x: number; y: number }
  stops: SurfaceVisual['stops']
}) {
  return <linearGradient id={id} x1={start.x} y1={start.y} x2={end.x} y2={end.y}>
    {stops.map((stop, i) => <stop key={i} offset={stop.offset} stopColor={stop.color} />)}
  </linearGradient>
}
export function SvgDefs({ visual, resourceNamespace }: { visual: LayoutVisualModel; resourceNamespace: string }) {
  return <defs>{visual.keys.map(key => {
    if (key.body.kind === 'jewel') return <Fragment key={key.id}>
      <SurfaceGradient id={resourceId(resourceNamespace, key.id, 'stone')} surface={key.body.stone.surface} />
      {key.body.stone.gloss?.surface && <SurfaceGradient id={resourceId(resourceNamespace, key.id, 'stone-gloss')}
        surface={key.body.stone.gloss.surface} />}
      {key.body.stone.specular?.surface && <SurfaceGradient id={resourceId(resourceNamespace, key.id, 'stone-specular')}
        surface={key.body.stone.specular.surface} />}
      {key.body.rim.lighting && <DirectionalGradient id={resourceId(resourceNamespace, key.id, 'gold-rim')}
        start={key.body.rim.lighting.gradient.start} end={key.body.rim.lighting.gradient.end} stops={key.body.rim.lighting.stops} />}
    </Fragment>
    if (key.body.relief?.kind !== 'concave-spherical') return null
    return <DirectionalGradient key={key.id} id={resourceId(resourceNamespace, key.id, 'concavity')}
      start={key.body.relief.gradient.start} end={key.body.relief.gradient.end} stops={key.body.relief.stops} />
  })}</defs>
}
