import { localToWorld } from '../geometry/transform'
import { PART_LAYERS } from '../model/items'
import type { LayoutPart } from '../model/layout'
import { ENCODER_DEFAULTS } from '../model/defaults'
import { mmToU } from '../units/measurement'
import { contrastRatio, mixColor, resolveRenderColor } from './color'
import type { PartVisualModel } from './types'

/** In u, except where it is a share of the radius. */
const KNOB_TOKENS = Object.freeze({
  /** The top, a little smaller than the knob is at its foot. */
  top: .84,
  sideDarken: .2,
  edgeDarken: .42,
  edgeWidth: .03,
  rimLighten: .45,
  rimWidth: .02,
  /** For a print: wide enough for two pixels at 300 dpi. */
  outlineWidth: mmToU(.2),
  markHalf: mmToU(1.5),
})

/** `backdrop` is the color behind the part; it only matters for an outline, which has to be seen on it. */
export function computePartVisual(part: LayoutPart, style: 'drawn' | 'outline', backdrop: string): PartVisualModel {
  const { width, height } = part.shape.primary, radius = part.circle.diameter / 2
  const common = { id: part.id, kind: part.kind, layer: PART_LAYERS[part.kind], radius,
    center: localToWorld({ x: width / 2, y: height / 2 }, part.position, part.rotation) }
  const { top, sideDarken, edgeDarken, edgeWidth, rimLighten, rimWidth, outlineWidth, markHalf } = KNOB_TOKENS
  if (style === 'outline') return { ...common, look: { kind: 'outline', width: outlineWidth, markHalf: Math.min(markHalf, radius / 2),
    color: contrastRatio('#000000', backdrop) >= contrastRatio('#FFFFFF', backdrop) ? '#000000' : '#FFFFFF' } }
  const color = resolveRenderColor(part.color, ENCODER_DEFAULTS.color).value
  // Thinner on a very small knob, which would be all edge otherwise.
  const thin = (value: number) => Math.min(value, radius / 5)
  return { ...common, look: { kind: 'drawn', topRadius: radius * top, topColor: color,
    sideColor: mixColor(color, '#000000', sideDarken), edgeColor: mixColor(color, '#000000', edgeDarken), edgeWidth: thin(edgeWidth),
    rimColor: mixColor(color, '#FFFFFF', rimLighten), rimWidth: thin(rimWidth) } }
}
