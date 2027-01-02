import type { DocumentOperation } from '../../../core/editor/documentTransaction'
import { normalizeDegrees } from '../../../core/geometry/angle'
import type { LayoutPart } from '../../../core/model/layout'

/** One step of the history for every part it changes. */
function operation(ids: readonly string[], change: (part: LayoutPart) => LayoutPart): DocumentOperation {
  return { affectedKeyIds: ids, update: layout => ({ ...layout, parts: layout.parts.map(part => ids.includes(part.id) ? change(part) : part) }) }
}

export const setPartPosition = (id: string, axis: 'x' | 'y', value: number) =>
  operation([id], part => ({ ...part, position: { ...part.position, [axis]: value } }))
export const setPartRotation = (id: string, degrees: number) => operation([id], part => ({ ...part, rotation: normalizeDegrees(degrees) }))
export const setFootprint = (ids: readonly string[], field: 'width' | 'height', value: number) =>
  operation(ids, part => ({ ...part, shape: { ...part.shape, primary: { ...part.shape.primary, [field]: value } } }))
/** In u, like every size of the model. */
export const setDiameter = (ids: readonly string[], diameter: number) => operation(ids, part => ({ ...part, circle: { ...part.circle, diameter } }))
export const setPush = (ids: readonly string[], push: boolean) => operation(ids, part => ({ ...part, push }))
export const setPartColor = (ids: readonly string[], color: string) => operation(ids, part => ({ ...part, color }))
