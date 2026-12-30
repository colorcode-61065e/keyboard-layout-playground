import type { Bounds } from '../../../core/geometry/rect'
import { mixColor } from '../../../core/rendering/color'
import { computeWoodGrain, DESK_COLORS_HEX, DESK_LIGHT, DESK_SHADOWS, DESK_TOKENS, matStitching, shadowLayers, SOFT_FADE } from '../../../core/rendering/deskScene'
import type { DeskScene, ShadowSpec } from '../../../core/rendering/deskScene'
import type { CaseVisual } from '../../../core/rendering/types'

const at = (value: number) => Math.round(value * 1e4) / 1e4
const box = ({ minX, minY, maxX, maxY }: Bounds, inset = 0) => ({ x: at(minX + inset), y: at(minY + inset), width: at(maxX - minX - 2 * inset), height: at(maxY - minY - 2 * inset) })

/** Each layer is the shape and a line around it, faded as one: they overlap without a darker rim. */
function Shadow({ spec, shapeId, name }: { spec: ShadowSpec; shapeId: string; name: string }) {
  return <g data-desk-shadow={name} fill="#000000" stroke="#000000" strokeLinejoin="round">
    {shadowLayers(spec).map((layer, index) => <use key={index} href={'#' + shapeId} opacity={layer.opacity} strokeWidth={at(layer.growth * 2)}
      transform={`translate(${layer.offset.x} ${layer.offset.y})`} />)}
  </g>
}

/**
 * Daylight over the whole image, from beyond its upper left corner: bright near it, dark towards the lower right. The
 * desk and the mat share its place, and differ in how much of it they show. No fade ends inside the image at an edge.
 */
function Daylight({ id, area, light, shade }: { id: string; area: Bounds; light: number; shade: number }) {
  const width = area.maxX - area.minX, height = area.maxY - area.minY, reach = Math.hypot(width, height)
  const stops = (color: string, strength: number) => SOFT_FADE.map(([offset, left]) => <stop key={offset} offset={offset} stopColor={color} stopOpacity={at(strength * left)} />)
  return <>
    <radialGradient id={id + '-light'} gradientUnits="userSpaceOnUse" cx={at(area.minX + width * .12)} cy={at(area.minY - height * .05)} r={at(reach * .8)}>{stops('#FFFFFF', light)}</radialGradient>
    <radialGradient id={id + '-shade'} gradientUnits="userSpaceOnUse" cx={at(area.maxX + width * .1)} cy={at(area.maxY + height * .15)} r={at(reach * .95)}>{stops('#000000', shade)}</radialGradient>
  </>
}

/** The desk to the edges of the image. */
export function DeskGround({ scene, area, namespace }: { scene: DeskScene; area: Bounds; namespace: string }) {
  const { color } = scene, id = namespace + '-desk'
  const grain = color === 'wood' ? computeWoodGrain(area, scene.center) : undefined
  return <g data-layer="desk">
    <defs><Daylight id={id} area={area} {...DESK_LIGHT[color]} /></defs>
    <rect data-desk={color} {...box(area)} fill={DESK_COLORS_HEX[color]} />
    {grain && <g data-desk-grain="" fill="none">{grain.lines.map((line, index) => <path key={index} d={line.d} stroke={line.color} strokeWidth={line.width} strokeOpacity={line.opacity} />)}</g>}
    <rect {...box(area)} fill={`url(#${id}-shade)`} /><rect {...box(area)} fill={`url(#${id}-light)`} />
  </g>
}

/** Below a name on the desk; `textId` is that of the text, which has no colour of its own. */
export function DeskNameShadow({ textId }: { textId: string }) {
  return <Shadow name="name" spec={DESK_SHADOWS.name} shapeId={textId} />
}

export function DeskMat({ scene, area, namespace }: { scene: DeskScene; area: Bounds; namespace: string }) {
  const { mat, matColor, matEdgeColor, stitchColor } = scene, { matRadius, matEdge, stitchWidth } = DESK_TOKENS
  const id = namespace + '-desk-mat', stitching = matStitching(mat), surface = { ...box(mat, matEdge), rx: at(matRadius - matEdge) }
  const bevel = .05
  return <g data-layer="mat">
    <defs>
      <Daylight id={id} area={area} {...DESK_LIGHT.mat} />
      <linearGradient id={id + '-bevel'} x1={0} y1={0} x2={1} y2={1}><stop offset={0} stopColor="#FFFFFF" stopOpacity={.4} />
        <stop offset={.5} stopColor="#808080" stopOpacity={0} /><stop offset={1} stopColor="#000000" stopOpacity={.28} /></linearGradient>
      <rect id={id} {...box(mat)} rx={at(matRadius)} />
      <path id={id + '-seam'} d={stitching.d} />
    </defs>
    <Shadow name="mat" spec={DESK_SHADOWS.mat} shapeId={id} />
    <rect data-desk-mat="" {...box(mat)} rx={at(matRadius)} fill={matEdgeColor} />
    <rect {...surface} fill={matColor} /><rect {...surface} fill={`url(#${id}-shade)`} /><rect {...surface} fill={`url(#${id}-light)`} />
    <rect {...box(mat, matEdge + bevel / 2)} rx={at(matRadius - matEdge - bevel / 2)} fill="none" stroke={`url(#${id}-bevel)`} strokeWidth={bevel} />
    <g data-desk-stitching="" fill="none" strokeWidth={at(stitchWidth)} strokeLinecap="round" strokeDasharray={`${stitching.dash} ${stitching.gap}`}>
      <use href={`#${id}-seam`} stroke="#000000" strokeOpacity={.3} transform="translate(.014 .02)" />
      <use href={`#${id}-seam`} stroke={stitchColor} />
    </g>
  </g>
}

/** Softly brighter at the upper left of each case, over its rim and its plate. */
export function CaseLight({ cases, namespace }: { cases: readonly CaseVisual[]; namespace: string }) {
  return <g data-layer="case-light">{cases.map((item, index) => {
    const id = `${namespace}-desk-case-light-${index}`
    return <g key={index}><linearGradient id={id} x1={0} y1={0} x2={1} y2={1}><stop offset={0} stopColor="#FFFFFF" stopOpacity={.34} /><stop offset={.45} stopColor="#FFFFFF" stopOpacity={.06} />
      <stop offset={.55} stopColor="#000000" stopOpacity={0} /><stop offset={1} stopColor="#000000" stopOpacity={.12} /></linearGradient>
    <path d={item.body.inner} fill={`url(#${id})`} /></g>
  })}</g>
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
        <stop offset={.5} stopColor={color} /><stop offset={1} stopColor={mixColor(color, '#000000', .2)} /></linearGradient>
      <radialGradient id={shine} cx={.3} cy={.3} r={.62}>{SOFT_FADE.map(([offset, left]) => <stop key={offset} offset={offset} stopColor="#FFFFFF" stopOpacity={at(.42 * left)} />)}</radialGradient>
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
