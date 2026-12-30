import type { Bounds } from '../../../core/geometry/rect'
import { mixColor } from '../../../core/rendering/color'
import { computeWoodGrain, DESK_COLORS_HEX, DESK_SHADOWS, DESK_TOKENS, shadowLayers } from '../../../core/rendering/deskScene'
import type { DeskScene, ShadowSpec } from '../../../core/rendering/deskScene'

const at = (value: number) => Math.round(value * 1e4) / 1e4
const box = ({ minX, minY, maxX, maxY }: Bounds, inset = 0) => ({ x: at(minX + inset), y: at(minY + inset), width: at(maxX - minX - 2 * inset), height: at(maxY - minY - 2 * inset) })

/** Each layer is the shape and a line around it, faded as one: they overlap without a darker rim. */
function Shadow({ spec, shapeId, name }: { spec: ShadowSpec; shapeId: string; name: string }) {
  return <g data-desk-shadow={name} fill="#000000" stroke="#000000" strokeLinejoin="round">
    {shadowLayers(spec).map((layer, index) => <use key={index} href={'#' + shapeId} opacity={layer.opacity} strokeWidth={at(layer.growth * 2)}
      transform={`translate(${layer.offset.x} ${layer.offset.y})`} />)}
  </g>
}

/** The desk to the edges of the image, and the mat on it. */
export function DeskGround({ scene, area, namespace }: { scene: DeskScene; area: Bounds; namespace: string }) {
  const { mat, color, matColor, matEdgeColor } = scene, { matRadius, matEdge } = DESK_TOKENS
  const light = namespace + '-desk-light', shape = namespace + '-desk-mat'
  const grain = color === 'wood' ? computeWoodGrain(area, scene.center) : undefined
  const strength = color === 'white' ? .05 : .09
  return <g data-layer="desk">
    <defs>
      <linearGradient id={light} x1={0} y1={0} x2={1} y2={1}><stop offset={0} stopColor="#FFFFFF" stopOpacity={color === 'black' ? .07 : .12} />
        <stop offset={.5} stopColor="#808080" stopOpacity={0} /><stop offset={1} stopColor="#000000" stopOpacity={strength} /></linearGradient>
      <rect id={shape} {...box(mat)} rx={at(matRadius)} />
    </defs>
    <rect data-desk={color} {...box(area)} fill={DESK_COLORS_HEX[color]} />
    {grain && <g data-desk-grain="">
      {grain.boards.map(board => <rect key={board.y} x={at(area.minX)} y={board.y} width={at(area.maxX - area.minX)} height={board.height} fill={board.color} />)}
      <g fill="none">{grain.lines.map((line, index) => <path key={index} d={line.d} stroke={line.color} strokeWidth={line.width} strokeOpacity={line.opacity} />)}</g>
      {grain.seams.map(y => <g key={y}><rect x={at(area.minX)} y={at(y - .025)} width={at(area.maxX - area.minX)} height={.05} fill="#5E3E22" fillOpacity={.5} />
        <rect x={at(area.minX)} y={at(y + .025)} width={at(area.maxX - area.minX)} height={.035} fill="#FFF1D8" fillOpacity={.35} /></g>)}
    </g>}
    <rect {...box(area)} fill={`url(#${light})`} />
    <Shadow name="mat" spec={DESK_SHADOWS.mat} shapeId={shape} />
    <rect data-desk-mat="" {...box(mat)} rx={at(matRadius)} fill={matEdgeColor} />
    <rect {...box(mat, matEdge)} rx={at(matRadius - matEdge)} fill={matColor} />
  </g>
}

export function KeyboardShadow({ scene, namespace }: { scene: DeskScene; namespace: string }) {
  const frame = namespace + '-desk-cases', keys = namespace + '-desk-keys'
  return <g data-layer="keyboard-shadow">
    <defs>{scene.caseShape && <path id={frame} d={scene.caseShape} />}{scene.keyShape && <path id={keys} d={scene.keyShape} />}</defs>
    {scene.caseShape && <Shadow name="keyboard" spec={DESK_SHADOWS.keyboard} shapeId={frame} />}
    {scene.keyShape && <Shadow name="keys" spec={DESK_SHADOWS.keys} shapeId={keys} />}
  </g>
}

/** From above, the buttons at the top: in half widths and half lengths from the middle. */
const MOUSE_OUTLINE = [[0, -1], [.66, -1, .95, -.88, .95, -.42], [.95, -.12, 1, .05, 1, .32], [1, .74, .62, 1, 0, 1],
  [-.62, 1, -1, .74, -1, .32], [-1, .05, -.95, -.12, -.95, -.42], [-.95, -.88, -.66, -1, 0, -1]]

export function DeskMouse({ mouse, namespace }: { mouse: NonNullable<DeskScene['mouse']>; namespace: string }) {
  const { bounds, color } = mouse
  const halfWidth = (bounds.maxX - bounds.minX) / 2, halfLength = (bounds.maxY - bounds.minY) / 2
  const outline = (inset: number) => MOUSE_OUTLINE.map((points, index) => (index ? 'C' : 'M')
    + points.map((value, i) => at(value * (i % 2 ? halfLength - inset : halfWidth - inset))).join(' ')).join('') + 'Z'
  const shape = namespace + '-desk-mouse', surface = namespace + '-desk-mouse-surface', shine = namespace + '-desk-mouse-shine'
  const line = mixColor(color, '#000000', .42), lit = mixColor(color, '#FFFFFF', .5)
  const seamY = -.1 * halfLength, seam = `M${at(-.93 * halfWidth)} ${at(seamY)}Q0 ${at(seamY + .5)} ${at(.93 * halfWidth)} ${at(seamY)}`
  const wheelY = -.56 * halfLength
  return <g data-layer="mouse" transform={`translate(${at((bounds.minX + bounds.maxX) / 2)} ${at((bounds.minY + bounds.maxY) / 2)})`}>
    <defs>
      <path id={shape} d={outline(0)} />
      <linearGradient id={surface} x1={.1} y1={0} x2={.9} y2={1}><stop offset={0} stopColor={mixColor(color, '#FFFFFF', .22)} />
        <stop offset={.5} stopColor={color} /><stop offset={1} stopColor={mixColor(color, '#000000', .16)} /></linearGradient>
      <radialGradient id={shine} cx={.36} cy={.62} r={.42}><stop offset={0} stopColor="#FFFFFF" stopOpacity={.28} /><stop offset={1} stopColor="#FFFFFF" stopOpacity={0} /></radialGradient>
    </defs>
    <Shadow name="mouse" spec={DESK_SHADOWS.mouse} shapeId={shape} />
    <use href={'#' + shape} fill={mixColor(color, '#000000', .3)} />
    <path d={outline(.03)} fill={lit} transform="translate(-.012 -.016)" />
    <path d={outline(.05)} fill={`url(#${surface})`} />
    <path d={outline(.05)} fill={`url(#${shine})`} />
    <g fill="none" strokeLinecap="round">
      <path d={seam} stroke={lit} strokeWidth={.03} transform="translate(.012 .03)" /><path d={seam} stroke={line} strokeWidth={.03} />
      <path d={`M0 ${at(-halfLength + .06)}V${at(seamY + .24)}`} stroke={lit} strokeWidth={.03} transform="translate(.028 0)" />
      <path d={`M0 ${at(-halfLength + .06)}V${at(seamY + .24)}`} stroke={line} strokeWidth={.03} />
    </g>
    <rect x={-.24} y={at(wheelY - .58)} width={.48} height={1.16} rx={.24} fill={line} />
    <rect x={-.15} y={at(wheelY - .46)} width={.3} height={.92} rx={.13} fill={mixColor(color, '#000000', .62)} />
    <path d={[-.3, -.15, 0, .15, .3].map(y => `M-.1 ${at(wheelY + y)}H.1`).join('')} stroke={mixColor(color, '#FFFFFF', .1)} strokeOpacity={.45} strokeWidth={.035} fill="none" />
  </g>
}
