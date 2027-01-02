import type { BallLook, PartVisualModel, PlatePartVisual, RoundPartVisual } from '../../../core/rendering/types'
import { LITERAL_TEXT } from './literalText'
import { resourceId } from './resourceId'
import type { BallResource } from './resourceId'

/** What is drawn of a part in one layer. `ballGrain` (0 to 1) is how much of the grain of a ball shows: without it, the ball is smooth. */
export function PartVisual({ visual, resourceNamespace, ballGrain = 0 }: { visual: PartVisualModel; resourceNamespace: string; ballGrain?: number }) {
  return visual.shape === 'round' ? <RoundPart visual={visual} resourceNamespace={resourceNamespace} ballGrain={ballGrain} /> : <PlatePart visual={visual} />
}

/** The color, as opaque as `slope` times one channel of the noise less `cut`. */
const flakes = (color: string, channel: 'green' | 'blue', slope: number, cut: number) =>
  [1, 3, 5].map(i => `0 0 0 0 ${Math.round(parseInt(color.slice(i, i + 2), 16) / 255 * 1e4) / 1e4}`).join(' ')
  + (channel === 'green' ? ` 0 ${slope} 0 0 ${-cut}` : ` 0 0 ${slope} 0 ${-cut}`)

/** The noise runs along the axes, which shows as a weave: it is turned, and what it is laid on is turned back. */
const NOISE_TURN = 30

/**
 * Around the origin, which is the middle of the ball: a browser computes the noise in these coordinates, so the same ball
 * has the same grain wherever it lies. The light does not turn with the part. Nothing reaches out of the circle, so there is no clip.
 */
function Ball({ look, radius, id, amount }: { look: BallLook; radius: number; id: (role: BallResource) => string; amount: number }) {
  const { body, grain, highlight, smooth, core, rim, edgeWidth } = look
  const url = (role: BallResource) => `url(#${id(role)})`
  const filter = { filterUnits: 'userSpaceOnUse', x: -radius, y: -radius, width: 2 * radius, height: 2 * radius, colorInterpolationFilters: 'sRGB' } as const
  const fade = (stops: BallLook['grain']['stops'], color = '#FFFFFF') => stops.map(stop => <stop key={stop.offset} offset={stop.offset} stopColor={color} stopOpacity={stop.opacity} />)
  const ellipse = `translate(${highlight.center.x} ${highlight.center.y}) rotate(45) scale(${highlight.squash} 1)`
  const grained = amount > 0, smoothed = amount < 1
  const dark = grain.dark.strength > 0
  const grains = <g data-part-grain="" transform={`rotate(${NOISE_TURN})`}>
    <circle r={radius - edgeWidth / 2} fill={url('ball-grain')} filter={url('ball-flakes')} />
    <circle r={radius - edgeWidth / 2} fill={url('ball-highlight')} filter={url('ball-sparkle')} opacity={highlight.opacity} />
  </g>
  return <>
    <defs>
      <radialGradient id={id('ball-body')} gradientUnits="userSpaceOnUse" cx={body.center.x} cy={body.center.y} r={body.radius}>
        {body.stops.map(stop => <stop key={stop.offset} offset={stop.offset} stopColor={stop.color} />)}</radialGradient>
      {smoothed && <>
        <radialGradient id={id('ball-veil')} gradientUnits="userSpaceOnUse" cx={grain.center.x} cy={grain.center.y} r={grain.radius}>{fade(smooth.veil.stops, smooth.veil.color)}</radialGradient>
        <radialGradient id={id('ball-gloss')} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={highlight.radius} gradientTransform={ellipse}>{fade(smooth.highlight)}</radialGradient>
      </>}
      {grained && <><radialGradient id={id('ball-grain')} gradientUnits="userSpaceOnUse" cx={grain.center.x} cy={grain.center.y} r={grain.radius} gradientTransform={`rotate(${-NOISE_TURN})`}>{fade(grain.stops)}</radialGradient>
      <filter id={id('ball-flakes')} {...filter}>
        <feTurbulence type="fractalNoise" baseFrequency={grain.frequency} numOctaves={1} seed={grain.seed} result="noise" />
        {dark && <><feColorMatrix in="noise" type="matrix" values={flakes(grain.dark.color, 'blue', 9 * grain.dark.strength, 5 * grain.dark.strength)} />
          <feComposite in2="SourceGraphic" operator="in" result="dark" /></>}
        <feColorMatrix in="noise" type="matrix" values={flakes(grain.light, 'green', 9, 5)} />
        <feComposite in2="SourceGraphic" operator="in" result="light" />
        {dark && <feMerge><feMergeNode in="dark" /><feMergeNode in="light" /></feMerge>}
      </filter>
      <radialGradient id={id('ball-highlight')} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={highlight.radius}
        gradientTransform={`rotate(${-NOISE_TURN}) ${ellipse}`}>{fade(highlight.stops)}</radialGradient>
      {/* Where the gradient and the noise together reach over 1, it is white. */}
      <filter id={id('ball-sparkle')} {...filter}>
        <feTurbulence type="fractalNoise" baseFrequency={highlight.frequency} numOctaves={1} seed={highlight.seed} />
        <feColorMatrix type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 2.2 0 0 0 -0.6" result="noise" />
        <feComposite in="SourceAlpha" in2="noise" operator="arithmetic" k1={0} k2={1} k3={highlight.amount} k4={-highlight.amount} />
        <feComponentTransfer result="shape"><feFuncA type="linear" slope={highlight.contrast} intercept={0} /></feComponentTransfer>
        <feFlood floodColor="#FFFFFF" /><feComposite in2="shape" operator="in" />
      </filter></>}
      <linearGradient id={id('ball-rim')} gradientUnits="userSpaceOnUse" x1={rim.from.x} y1={rim.from.y} x2={rim.to.x} y2={rim.to.y}>{fade(rim.stops)}</linearGradient>
    </defs>
    <circle data-part-ball="" r={radius - edgeWidth / 2} fill={url('ball-body')} />
    {smoothed && <g data-part-smooth="">
      <circle r={radius - edgeWidth / 2} fill={url('ball-veil')} />
      <circle r={radius - edgeWidth / 2} fill={url('ball-gloss')} opacity={highlight.opacity} />
    </g>}
    {grained && (smoothed
      // On a body of its own: what is opaque mixes by its opacity, where two half-transparent highlights would be dimmer than either.
      ? <g opacity={amount}><circle r={radius - edgeWidth / 2} fill={url('ball-body')} />{grains}</g> : grains)}
    <ellipse data-part-highlight="" rx={core.toLight} ry={core.across} transform={`translate(${core.center.x} ${core.center.y}) rotate(45)`} fill="#FFFFFF" opacity={core.opacity} />
    <circle r={rim.radius} fill="none" stroke={url('ball-rim')} strokeWidth={rim.width} />
    <circle r={radius - edgeWidth / 2} fill="none" stroke={look.edgeColor} strokeWidth={edgeWidth} />
  </>
}

/** Strokes of the drawn knob lie inside its radius, so that it measures what its diameter says. That of an outline runs on it. */
function RoundPart({ visual, resourceNamespace, ballGrain }: { visual: RoundPartVisual; resourceNamespace: string; ballGrain: number }) {
  const { look, radius, center } = visual
  const at = { cx: center.x, cy: center.y }
  if (look.kind === 'outline') return <g data-part-id={visual.id}>
    <circle data-part-outline="" {...at} r={radius} fill="none" stroke={look.color} strokeWidth={look.width} />
    <path data-part-center="" d={`M${center.x - look.markHalf} ${center.y}H${center.x + look.markHalf}M${center.x} ${center.y - look.markHalf}V${center.y + look.markHalf}`}
      fill="none" stroke={look.color} strokeWidth={look.width} />
  </g>
  if (look.kind === 'ball') return <g data-part-id={visual.id} transform={`translate(${center.x} ${center.y})`}>
    <Ball look={look} radius={radius} amount={ballGrain} id={role => resourceId(resourceNamespace, visual.id, role)} />
  </g>
  return <g data-part-id={visual.id}>
    <circle {...at} r={radius - look.edgeWidth / 2} fill={look.sideColor} stroke={look.edgeColor} strokeWidth={look.edgeWidth} />
    <circle {...at} r={look.topRadius} fill={look.topColor} stroke={look.rimColor} strokeWidth={look.rimWidth} />
  </g>
}

/** The same with the base of a trackball and with a board: the strokes of a drawn one lie inside, those of an outline on its edge. */
function PlatePart({ visual }: { visual: PlatePartVisual }) {
  const { look, position, rotation, width, height, radius, port, label } = visual
  const outline = look.kind === 'outline', line = outline ? look.width : look.edgeWidth, inset = outline ? 0 : line / 2
  const stroke = { stroke: outline ? look.color : look.edgeColor, strokeWidth: line }
  return <g data-part-id={visual.id} transform={`translate(${position.x} ${position.y}) rotate(${rotation})`}>
    <rect data-part-plate="" x={inset} y={inset} width={width - 2 * inset} height={height - 2 * inset} rx={radius - inset}
      fill={outline ? 'none' : look.fill} {...stroke} />
    {port && <rect data-part-port="" x={port.minX} y={port.minY + inset} width={port.maxX - port.minX} height={port.maxY - port.minY - inset} rx={port.radius}
      fill={port.fill ?? 'none'} stroke={port.edgeColor} strokeWidth={port.edgeWidth} />}
    {label && <text data-part-label="" x={label.x} y={label.y} fill={label.color} fontSize={label.fontSize} fontFamily={label.font.fontFamily}
      fontWeight={label.font.fontWeight} fontStyle={label.font.fontStyle} textAnchor="middle" {...LITERAL_TEXT}>{label.text}</text>}
  </g>
}
