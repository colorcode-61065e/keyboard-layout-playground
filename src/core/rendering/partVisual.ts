import { localCircleCentre } from '../geometry/keyShape'
import { localToWorld } from '../geometry/transform'
import type { Board, Encoder, LayoutPart, Trackball } from '../model/layout'
import { ENCODER_DEFAULTS, TRACKBALL_DEFAULTS } from '../model/defaults'
import { trackballHasBase } from '../model/partSizes'
import { mmToU } from '../units/measurement'
import { contrastRatio, mixColor, resolveRenderColor } from './color'
import { centralBaselineShift } from './textBaseline'
import { estimateTextWidthEm } from './textWidth'
import { DEFAULT_LEGEND_FONT } from './tokens'
import type { PartVisualModel, PlatePartVisual, RoundPartVisual } from './types'

/** In u, except where it is a share of the radius. */
const KNOB_TOKENS = Object.freeze({
  /** The top, a little smaller than the knob is at its foot. */
  top: .84,
  sideDarken: .2,
  edgeDarken: .42,
  edgeWidth: .03,
  rimLighten: .45,
  rimWidth: .02,
})
/** For a print: wide enough for two pixels at 300 dpi. */
const OUTLINE_TOKENS = Object.freeze({ width: mmToU(.2), markHalf: mmToU(1.5) })
/** Places and radii are shares of the radius. */
const BALL_TOKENS = Object.freeze({
  shade: .12,
  edgeDarken: .45,
  edgeWidth: .025,
  lit: { at: -.07, radius: .86 },
  gloss: { at: -.36, radius: .17, lighten: .85 },
})
/**
 * Neither has a colour of its own to set. The base is the grey of a metal plate: darker than the keys and the cases
 * that take their colour from them, lighter than a dark background, and not as light as the ball. The board is the
 * green of a circuit board, toned down.
 */
const PLATE_TOKENS = Object.freeze({
  radius: mmToU(1.5),
  edgeWidth: .025,
  edgeDarken: .35,
  base: '#A7ABB2',
  board: '#4B6E60',
  port: { width: mmToU(9), height: mmToU(3), widthShare: .5, heightShare: .2, radius: mmToU(.7), color: '#C4C8CD' },
  label: { fontSize: .2, minFontSize: .08, margin: .07, color: '#F1F5F2' },
})

type Style = 'drawn' | 'outline'
const outlineColor = (backdrop: string) => contrastRatio('#000000', backdrop) >= contrastRatio('#FFFFFF', backdrop) ? '#000000' : '#FFFFFF'

function roundVisual(part: Encoder | Trackball, style: Style, backdrop: string): RoundPartVisual {
  const radius = part.circle.diameter / 2, center = localToWorld(localCircleCentre(part.shape, part.circle), part.position, part.rotation)
  const common = { id: part.id, kind: part.kind, shape: 'round', layer: 'above-keys', radius, center } as const
  if (style === 'outline') return { ...common, look: { kind: 'outline', width: OUTLINE_TOKENS.width,
    markHalf: Math.min(OUTLINE_TOKENS.markHalf, radius / 2), color: outlineColor(backdrop) } }
  // Thinner on a very small knob, which would be all edge otherwise.
  const thin = (value: number) => Math.min(value, radius / 5)
  if (part.kind === 'trackball') {
    const { shade, edgeDarken, edgeWidth, lit, gloss } = BALL_TOKENS, color = resolveRenderColor(part.color, TRACKBALL_DEFAULTS.color).value
    // The light does not turn with the part.
    const spot = (at: number, share: number, fill: string) => ({ center: { x: center.x + at * radius, y: center.y + at * radius }, radius: share * radius, color: fill })
    return { ...common, look: { kind: 'ball', color: mixColor(color, '#000000', shade), edgeColor: mixColor(color, '#000000', edgeDarken), edgeWidth: thin(edgeWidth),
      lit: spot(lit.at, lit.radius, color), gloss: spot(gloss.at, gloss.radius, mixColor(color, '#FFFFFF', gloss.lighten)) } }
  }
  const { top, sideDarken, edgeDarken, edgeWidth, rimLighten, rimWidth } = KNOB_TOKENS
  const color = resolveRenderColor(part.color, ENCODER_DEFAULTS.color).value
  return { ...common, look: { kind: 'drawn', topRadius: radius * top, topColor: color,
    sideColor: mixColor(color, '#000000', sideDarken), edgeColor: mixColor(color, '#000000', edgeDarken), edgeWidth: thin(edgeWidth),
    rimColor: mixColor(color, '#FFFFFF', rimLighten), rimWidth: thin(rimWidth) } }
}

function plateVisual(part: Trackball | Board, style: Style, backdrop: string): PlatePartVisual {
  const { width, height } = part.shape.primary, least = Math.min(width, height), ink = outlineColor(backdrop)
  const fill = part.kind === 'board' ? PLATE_TOKENS.board : PLATE_TOKENS.base
  const edge = { edgeColor: mixColor(fill, '#000000', PLATE_TOKENS.edgeDarken), edgeWidth: Math.min(PLATE_TOKENS.edgeWidth, least / 10) }
  const plate: PlatePartVisual = { id: part.id, kind: part.kind, shape: 'plate', layer: 'below-keys', position: part.position, rotation: part.rotation,
    width, height, radius: Math.min(PLATE_TOKENS.radius, least / 4),
    look: style === 'outline' ? { kind: 'outline', color: ink, width: OUTLINE_TOKENS.width } : { kind: 'drawn', fill, ...edge } }
  if (part.kind !== 'board') return plate
  const { port, label } = PLATE_TOKENS
  const portWidth = Math.min(port.width, width * port.widthShare), portHeight = Math.min(port.height, height * port.heightShare)
  plate.port = { minX: (width - portWidth) / 2, maxX: (width + portWidth) / 2, minY: 0, maxY: portHeight, radius: Math.min(port.radius, portHeight / 3),
    ...(style === 'outline' ? { fill: undefined, edgeColor: ink, edgeWidth: OUTLINE_TOKENS.width } : { fill: port.color, ...edge }) }
  // One line, whatever is in the name.
  const text = part.label?.replace(/\s+/g, ' ').trim()
  if (text) {
    // As large as it fits between the sides and below the port. One too long even for the smallest size sticks out.
    const room = Math.min((width - 2 * label.margin) / estimateTextWidthEm(text), height - 2 * portHeight)
    const fontSize = Math.max(label.minFontSize, Math.min(label.fontSize, room))
    plate.label = { text, x: width / 2, y: height / 2 + centralBaselineShift(DEFAULT_LEGEND_FONT, fontSize), fontSize,
      color: style === 'outline' ? ink : label.color, font: DEFAULT_LEGEND_FONT }
  }
  return plate
}

/** What is drawn of a part: one thing for each layer it is in. `backdrop` is the color behind it; it only matters for an outline, which has to be seen on it. */
export function computePartVisuals(part: LayoutPart, style: Style, backdrop: string): PartVisualModel[] {
  if (part.kind === 'board') return [plateVisual(part, style, backdrop)]
  const round = roundVisual(part, style, backdrop)
  return part.kind === 'trackball' && trackballHasBase(part) ? [plateVisual(part, style, backdrop), round] : [round]
}
