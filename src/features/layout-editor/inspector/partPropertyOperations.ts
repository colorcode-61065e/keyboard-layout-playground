import type { DocumentOperation } from '../../../core/editor/documentTransaction'
import { normalizeDegrees } from '../../../core/geometry/angle'
import { TRACKBALL_DEFAULTS } from '../../../core/model/defaults'
import type { LayoutPart, Trackball } from '../../../core/model/layout'
import { trackballBaseGuide, trackballHasBase } from '../../../core/model/partSizes'
import type { BoardType } from '../../../core/model/partSizes'
import { mmToU } from '../../../core/units/measurement'

/** A ball that has lost its base has no color for it either, so what is seen here is what TOML brings back. */
const withoutLostBase = (part: LayoutPart): LayoutPart =>
  part.kind === 'trackball' && !trackballHasBase(part) ? { ...part, baseColor: TRACKBALL_DEFAULTS.baseColor } : part

/** One step of the history for every part it changes. */
function operation(ids: readonly string[], change: (part: LayoutPart) => LayoutPart): DocumentOperation {
  return { affectedKeyIds: ids, update: layout => ({ ...layout, parts: layout.parts.map(part => ids.includes(part.id) ? withoutLostBase(change(part)) : part) }) }
}

const onTrackballs = (ids: readonly string[], change: (part: Trackball) => Trackball) =>
  operation(ids, part => part.kind === 'trackball' ? change(part) : part)

export const setPartPosition = (id: string, axis: 'x' | 'y', value: number) =>
  operation([id], part => ({ ...part, position: { ...part.position, [axis]: value } }))
export const setPartRotation = (ids: readonly string[], degrees: number) => operation(ids, part => ({ ...part, rotation: normalizeDegrees(degrees) }))
export const setFootprint = (ids: readonly string[], field: 'width' | 'height', value: number) =>
  operation(ids, part => ({ ...part, shape: { ...part.shape, primary: { ...part.shape.primary, [field]: value } } }))
/** In u, like every size of the model. The footprint stays as it is. */
export const setDiameter = (ids: readonly string[], diameter: number) => operation(ids, part =>
  part.kind === 'encoder' ? { ...part, circle: { ...part.circle, diameter } } : part.kind === 'trackball' ? { ...part, circle: { ...part.circle, diameter } } : part)
export const setPush = (ids: readonly string[], push: boolean) => operation(ids, part => part.kind === 'encoder' ? { ...part, push } : part)
export const setPartColor = (ids: readonly string[], color: string) => operation(ids, part => part.kind === 'board' ? part : { ...part, color })
/** Of those that have a base. */
export const setBaseColor = (ids: readonly string[], baseColor: string) =>
  onTrackballs(ids, part => trackballHasBase(part) ? { ...part, baseColor } : part)

export const setBallOffset = (ids: readonly string[], axis: 'x' | 'y', value: number) =>
  onTrackballs(ids, part => ({ ...part, circle: { ...part.circle, offset: { ...part.circle.offset, [axis]: value } } }))
/** To the size that goes with the ball of each. */
export const setGuideBase = (ids: readonly string[]) =>
  onTrackballs(ids, part => ({ ...part, shape: { ...part.shape, primary: trackballBaseGuide(part.circle.diameter) } }))
/** As large as the ball and right below it: then it is not drawn. */
export const fitBaseToBall = (ids: readonly string[]) => onTrackballs(ids, part => ({ ...part,
  shape: { ...part.shape, primary: { width: part.circle.diameter, height: part.circle.diameter } }, circle: { ...part.circle, offset: { x: 0, y: 0 } } }))

/** The size and the name together, also over a name of one's own. */
export const setBoardType = (ids: readonly string[], type: BoardType) => operation(ids, part => part.kind !== 'board' ? part
  : { ...part, label: type.label, shape: { ...part.shape, primary: { width: mmToU(type.widthMm), height: mmToU(type.heightMm) } } })
export const setBoardLabel = (ids: readonly string[], label: string) => operation(ids, part => {
  if (part.kind !== 'board') return part
  const next = { ...part, label: label.trim() }
  if (next.label === '') delete (next as { label?: string }).label
  return next
})
