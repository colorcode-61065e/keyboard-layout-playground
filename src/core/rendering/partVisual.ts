import { localCircleCentre } from '../geometry/keyShape'
import { localToWorld } from '../geometry/transform'
import type { Board, Encoder, LayoutPart, Trackball } from '../model/layout'
import { ENCODER_DEFAULTS, TRACKBALL_DEFAULTS } from '../model/defaults'
import { trackballHasBase } from '../model/partSizes'
import { mmToU } from '../units/measurement'
import { contrastRatio, mixColor, relativeLuminance, resolveRenderColor } from './color'
import { centralBaselineShift } from './textBaseline'
import { estimateTextWidthEm } from './textWidth'
import { DEFAULT_LEGEND_FONT } from './tokens'
import type { BallLook, PartVisualModel, PlatePartVisual, RoundPartVisual } from './types'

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
const share = (value: number, from: number, to: number) => Math.max(0, Math.min(1, (value - from) / (to - from)))
/** Places, radii and widths are shares of the radius, except the width of the edge. */
const BALL_TOKENS = Object.freeze({
  edgeDarken: .45,
  edgeWidth: .025,
  body: { x: -.3, y: -.32, radius: 1.42, lighten: .32, darken: .5, deepen: .72, middle: .38, dark: .78 },
  grain: { x: -.25, y: -.28, radius: 1.15, stops: [{ offset: 0, opacity: .9 }, { offset: .6, opacity: .45 }, { offset: 1, opacity: .12 }],
    frequency: 86, seed: 21, lighten: .78, darken: .5, darkFrom: .45, darkFull: .8 },
  highlight: { at: -.37, radius: .62, squash: .58,
    stops: [{ offset: 0, opacity: 1 }, { offset: .22, opacity: .95 }, { offset: .55, opacity: .5 }, { offset: 1, opacity: 0 }],
    frequency: 75, seed: 7, opacity: .92, contrast: 9 },
  core: { at: -.39, toLight: .05, across: .105, opacity: .95 },
  rim: { width: .045, from: -.75, to: .1, stops: [{ offset: 0, opacity: .65 }, { offset: .45, opacity: .25 }, { offset: 1, opacity: 0 }] },
  /** From the smaller to the larger radius the grain of the highlight grows to its full amount: a small one would be all grain. */
  fullGrain: { from: mmToU(5), to: mmToU(9.5), least: .5 },
  /** How much of the ball the flakes cover where they are not faded (measured). */
  flakesCover: .165,
  /** CSS pixels to 1u. Up to the first the grain would be one coarse dot for each pixel, from the second on it shows as it is. */
  grainShows: { from: 48, to: 62 },
})
/** How much of the grain a screen shows, 0 to 1. Pictures that are exported have all of it. */
export const ballGrainAt = (pixelsPerU: number) => share(pixelsPerU, BALL_TOKENS.grainShows.from, BALL_TOKENS.grainShows.to)

/** Nine equally likely values of the noise in the highlight: .5 on average, with a standard deviation of .228 (measured). */
const HIGHLIGHT_NOISE = [-1.6, -.97, -.59, -.28, 0, .28, .59, .97, 1.6].map(deviations => .5 + .228 * deviations)
/** How much of the highlight is white, on average, where its gradient is as opaque as `opacity`: what the filter does with each value of the noise. */
const highlightCover = (opacity: number, amount: number, contrast: number) =>
  HIGHLIGHT_NOISE.reduce((sum, noise) => sum + share(contrast * (opacity + amount * (noise - 1)), 0, 1), 0) / HIGHLIGHT_NOISE.length
/** The opacity of a gradient at `offset`. */
function opacityAt(stops: readonly { offset: number; opacity: number }[], offset: number): number {
  const next = stops.findIndex(stop => stop.offset >= offset)
  if (next <= 0) return stops[0].opacity
  const a = stops[next - 1], b = stops[next]
  return a.opacity + (b.opacity - a.opacity) * (offset - a.offset) / (b.offset - a.offset)
}

function ballLook(color: string, radius: number, edgeWidth: number): BallLook {
  const { edgeDarken, body, grain, highlight, core, rim, fullGrain } = BALL_TOKENS
  const at = (x: number, y = x) => ({ x: x * radius, y: y * radius })
  // Only the grain of a light ball needs dark flakes: light ones do not show on it.
  const lightness = relativeLuminance(color)
  const amount = fullGrain.least + (1 - fullGrain.least) * share(radius, fullGrain.from, fullGrain.to)
  const width = rim.width * radius, contrast = highlight.contrast * amount
  const light = mixColor(color, '#FFFFFF', grain.lighten), dark = { color: mixColor(color, '#000000', grain.darken), strength: share(lightness, grain.darkFrom, grain.darkFull) }
  return { kind: 'ball', edgeColor: mixColor(color, '#000000', edgeDarken), edgeWidth,
    body: { center: at(body.x, body.y), radius: body.radius * radius, stops: [{ offset: 0, color: mixColor(color, '#FFFFFF', body.lighten) }, { offset: body.middle, color },
      { offset: body.dark, color: mixColor(color, '#000000', body.darken) }, { offset: 1, color: mixColor(color, '#000000', body.deepen) }] },
    grain: { center: at(grain.x, grain.y), radius: grain.radius * radius, stops: grain.stops, frequency: grain.frequency, seed: grain.seed,
      light, dark },
    highlight: { center: at(highlight.at), radius: highlight.radius * radius, squash: highlight.squash, stops: highlight.stops,
      frequency: highlight.frequency, seed: highlight.seed, amount, contrast, opacity: highlight.opacity },
    smooth: {
      veil: { color: mixColor(light, dark.color, dark.strength / (1 + dark.strength)),
        stops: grain.stops.map(stop => ({ offset: stop.offset, opacity: stop.opacity * BALL_TOKENS.flakesCover * (1 + dark.strength) })) },
      highlight: [0, .15, .3, .4, .5, .6, .7, .8, .9, 1].map(offset => ({ offset, opacity: highlightCover(opacityAt(highlight.stops, offset), amount, contrast) })),
    },
    core: { center: at(core.at), toLight: core.toLight * radius, across: core.across * radius, opacity: core.opacity },
    // Right inside the edge, which would cover it.
    rim: { radius: radius - edgeWidth - width / 2, width, from: at(rim.from), to: at(rim.to), stops: rim.stops } }
}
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
    return { ...common, look: ballLook(resolveRenderColor(part.color, TRACKBALL_DEFAULTS.color).value, radius, thin(BALL_TOKENS.edgeWidth)) }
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
