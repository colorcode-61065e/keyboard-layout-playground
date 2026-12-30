import type { CaseVisual as CaseVisualModel, CaseLevelVisual } from '../../../core/rendering/types'

/** Shaded edge, lit edge, then the surface: the same shape three times, the second one moved towards the light. */
function CaseLevel({ level, name }: { level: CaseLevelVisual; name: 'body' | 'plate' }) {
  return <g data-case-level={name}>
    <path d={level.outer} fill={level.outerColor} />
    <path d={level.inner} fill={level.litColor} transform={`translate(${level.offset.x} ${level.offset.y})`} />
    <path d={level.inner} fill={level.fill} />
  </g>
}

export function CaseVisual({ visual }: { visual: CaseVisualModel }) {
  return <g data-case=""><CaseLevel level={visual.body} name="body" /><CaseLevel level={visual.plate} name="plate" /></g>
}
