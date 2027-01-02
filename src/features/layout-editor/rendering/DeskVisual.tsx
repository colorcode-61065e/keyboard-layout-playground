import type { Bounds } from '../../../core/geometry/rect'
import { mixColor } from '../../../core/rendering/color'
import { DESK_COLORS_HEX, DESK_KEY_TONE, DESK_SHADOWS, DESK_SURFACE, DESK_TOKENS, matDaylightShare, matStitching, shadowColorOn, shadowReach, SOFT_FADE } from '../../../core/rendering/deskScene'
import type { DeskScene } from '../../../core/rendering/deskScene'
import type { CaseVisual, LayoutVisualModel } from '../../../core/rendering/types'
import { mmToU } from '../../../core/units/measurement'
import type { DeskPictures, OverlayPictures } from '../io/deskPictures'

const at = (value: number) => Math.round(value * 1e4) / 1e4
const box = ({ minX, minY, maxX, maxY }: Bounds, inset = 0) => ({ x: at(minX + inset), y: at(minY + inset), width: at(maxX - minX - 2 * inset), height: at(maxY - minY - 2 * inset) })

const ids = (namespace: string) => ({ cases: namespace + '-desk-cases', looseKeys: namespace + '-desk-keys', parts: namespace + '-desk-parts', looseParts: namespace + '-desk-loose-parts', plates: namespace + '-desk-plates', loosePlates: namespace + '-desk-loose-plates', mouse: namespace + '-desk-mouse',
  grain: namespace + '-desk-grain', daylight: namespace + '-desk-daylight', inCases: namespace + '-desk-in-cases' })

/** The shape, blurred. `on` is the colour of what the shadow falls on, `reach` the box of the shape. */
function Shadow({ name, shapeId, on, reach }: { name: keyof typeof DESK_SHADOWS; shapeId: string; on: string; reach: Bounds }) {
  return <g data-desk-shadow={name} fill={shadowColorOn(on)}>{DESK_SHADOWS[name].map((spec, index) => {
    const id = `${shapeId}-blur-${index}`
    return <g key={index}>
      <filter id={id} colorInterpolationFilters="sRGB" filterUnits="userSpaceOnUse" {...box(reach, -shadowReach(spec))}><feGaussianBlur stdDeviation={spec.blur} /></filter>
      <g filter={`url(#${id})`} opacity={spec.opacity}><use href={'#' + shapeId} transform={`translate(${spec.offset.x} ${spec.offset.y})`} /></g>
    </g>
  })}</g>
}

function Overlay({ pictures, ...place }: { pictures: OverlayPictures; x?: number; y?: number; width: number; height: number }) {
  return <>{[pictures.dark, pictures.bright].map((href, index) => <image key={index} {...place} preserveAspectRatio="xMidYMid slice" href={href} />)}</>
}

const GRAIN_TILE = 2.2
/** The picture of the grain side by side over `area`. It is in the image once, 1 u wide, however often it is used. */
function Grain({ id, namespace, area, opacity, clip }: { id: string; namespace: string; area: Bounds; opacity: number; clip: string }) {
  const columns = Math.ceil((area.maxX - area.minX) / GRAIN_TILE), rows = Math.ceil((area.maxY - area.minY) / GRAIN_TILE)
  return <g data-desk-grain="" clipPath={`url(#${clip})`} opacity={opacity}><g transform={`translate(${at(area.minX)} ${at(area.minY)}) scale(${GRAIN_TILE})`}>
    <defs><g id={id}>{Array.from({ length: columns }, (_, index) => <use key={index} href={'#' + ids(namespace).grain} x={index} />)}</g></defs>
    {Array.from({ length: rows }, (_, index) => <use key={index} href={'#' + id} y={index} />)}
  </g></g>
}

/** The desk to the edges of the image. */
export function DeskGround({ scene, area, namespace, pictures }: { scene: DeskScene; area: Bounds; namespace: string; pictures: DeskPictures }) {
  return <g data-layer="desk">
    <defs><image id={ids(namespace).grain} width={1} height={1} href={pictures.grain} /></defs>
    <rect data-desk={scene.color} {...box(area)} fill={DESK_COLORS_HEX[scene.color]} />
    {pictures.wood && <image data-desk-wood="" {...box(area)} preserveAspectRatio="xMidYMid slice" href={pictures.wood} />}
  </g>
}

const LEATHER_WIDTH = mmToU(300)
const LEATHER_HEIGHT = LEATHER_WIDTH * 9 / 16
/** The picture goes on from its right to its left edge and from its lower to its upper one, so it is laid side by side as it is. */
function Leather({ mat, clip, pictures }: { mat: Bounds; clip: string; pictures: DeskPictures }) {
  const count = (length: number, size: number) => Math.ceil(length / size - 1e-6), id = clip + '-leather'
  const columns = count(mat.maxX - mat.minX, LEATHER_WIDTH), rows = count(mat.maxY - mat.minY, LEATHER_HEIGHT)
  return <g data-desk-leather="" clipPath={`url(#${clip})`}>
    <defs><g id={id}><Overlay pictures={pictures.leather} width={at(LEATHER_WIDTH)} height={at(LEATHER_HEIGHT)} /></g></defs>
    <g opacity={DESK_SURFACE.leather}>{Array.from({ length: rows * columns }, (_, index) =>
      <use key={index} href={'#' + id} x={at(mat.minX + index % columns * LEATHER_WIDTH)} y={at(mat.minY + Math.floor(index / columns) * LEATHER_HEIGHT)} />)}</g>
  </g>
}

export function DeskMat({ scene, area, namespace, pictures }: { scene: DeskScene; area: Bounds; namespace: string; pictures: DeskPictures }) {
  const { mat, matColor, matEdgeColor, stitchColor } = scene, { matRadius, matEdge, stitchWidth } = DESK_TOKENS
  const id = namespace + '-desk-mat', stitching = matStitching(mat), surface = { ...box(mat, matEdge), rx: at(matRadius - matEdge) }
  const bevel = .05, share = matDaylightShare(matColor), { daylight } = ids(namespace)
  return <g data-layer="mat">
    <defs>
      <clipPath id={id + '-clip'}><rect {...surface} /></clipPath>
      <linearGradient id={id + '-bevel'} x1={0} y1={0} x2={1} y2={1}><stop offset={0} stopColor="#FFFFFF" stopOpacity={.4} />
        <stop offset={.5} stopColor="#808080" stopOpacity={0} /><stop offset={1} stopColor="#000000" stopOpacity={.28} /></linearGradient>
      <rect id={id} {...box(mat)} rx={at(matRadius)} />
      <path id={id + '-seam'} d={stitching.d} />
    </defs>
    <Shadow name="mat" shapeId={id} on={DESK_COLORS_HEX[scene.color]} reach={mat} />
    <rect data-desk-mat="" {...box(mat)} rx={at(matRadius)} fill={matEdgeColor} />
    <rect {...surface} fill={matColor} />
    <Leather mat={mat} clip={id + '-clip'} pictures={pictures} />
    <rect {...box(mat, matEdge + bevel / 2)} rx={at(matRadius - matEdge - bevel / 2)} fill="none" stroke={`url(#${id}-bevel)`} strokeWidth={bevel} />
    <g data-desk-stitching="" fill="none" strokeWidth={at(stitchWidth)} strokeLinecap="round" strokeDasharray={`${stitching.dash} ${stitching.gap}`}>
      <use href={`#${id}-seam`} stroke="#000000" strokeOpacity={.3} transform="translate(.014 .02)" />
      <use href={`#${id}-seam`} stroke={stitchColor} />
    </g>
    {/* A dark mat has its own, weaker light, below what lies on it; Daylight leaves the mat out then. */}
    {share < 1 && <><defs><g id={daylight}><Overlay pictures={pictures.daylight} {...box(area)} /></g><clipPath id={id + '-light-clip'}><use href={'#' + id} /></clipPath></defs>
      <g data-desk-mat-light="" clipPath={`url(#${id}-light-clip)`}><use href={'#' + daylight} opacity={at(DESK_SURFACE.daylight[scene.color] * share)} /></g></>}
  </g>
}

/** The daylight over everything but the names. */
export function Daylight({ scene, area, namespace, pictures }: { scene: DeskScene; area: Bounds; namespace: string; pictures: DeskPictures }) {
  const { mat, mouse } = scene, strength = DESK_SURFACE.daylight[scene.color], id = ids(namespace)
  if (matDaylightShare(scene.matColor) === 1) return <g data-layer="daylight" opacity={strength}><Overlay pictures={pictures.daylight} {...box(area)} /></g>
  const r = DESK_TOKENS.matRadius, arc = (x: number, y: number) => `A${at(r)} ${at(r)} 0 0 1 ${at(x)} ${at(y)}`
  return <g data-layer="daylight">
    {/* All but the mat, and what lies on it. */}
    <clipPath id={id.daylight + '-clip'}>
      <path clipRule="evenodd" d={frame(area) + `M${at(mat.minX + r)} ${at(mat.minY)}H${at(mat.maxX - r)}${arc(mat.maxX, mat.minY + r)}V${at(mat.maxY - r)}${arc(mat.maxX - r, mat.maxY)}`
        + `H${at(mat.minX + r)}${arc(mat.minX, mat.maxY - r)}V${at(mat.minY + r)}${arc(mat.minX + r, mat.minY)}Z`} />
      {scene.caseShape && <use href={'#' + id.cases} />}{scene.keyShape && <use href={'#' + id.looseKeys} />}{scene.loosePartShape && <use href={'#' + id.looseParts} />}{scene.loosePlateShape && <use href={'#' + id.loosePlates} />}
      {mouse && <use href={'#' + id.mouse} transform={mousePlace(mouse.bounds)} />}
    </clipPath>
    <g clipPath={`url(#${id.daylight}-clip)`}><use href={'#' + id.daylight} opacity={strength} /></g>
  </g>
}

/** A rectangle to cut a hole into, with evenodd. */
const frame = ({ minX, minY, maxX, maxY }: Bounds) => `M${at(minX)} ${at(minY)}H${at(maxX)}V${at(maxY)}H${at(minX)}Z`
const larger = ({ minX, minY, maxX, maxY }: Bounds, by: number): Bounds => ({ minX: minX - by, minY: minY - by, maxX: maxX + by, maxY: maxY + by })

/** Of the cases, on the mat. */
export function KeyboardShadow({ scene, namespace }: { scene: DeskScene; namespace: string }) {
  const { cases, looseKeys, parts, looseParts, plates, loosePlates } = ids(namespace)
  return <g data-layer="keyboard-shadow">
    <defs>{scene.caseShape && <path id={cases} d={scene.caseShape} />}{scene.keyShape && <path id={looseKeys} d={scene.keyShape} />}
      {scene.partShape && <path id={parts} d={scene.partShape} />}{scene.loosePartShape && <path id={looseParts} d={scene.loosePartShape} />}
      {scene.plateShape && <path id={plates} d={scene.plateShape} />}{scene.loosePlateShape && <path id={loosePlates} d={scene.loosePlateShape} />}</defs>
    {scene.caseShape && <Shadow name="keyboard" shapeId={cases} on={scene.matColor} reach={scene.keyboard} />}
  </g>
}

/** On the cases, below the plates of the groups: softly brighter at the upper left, a rounded rim, and the grain. */
export function CaseSurface({ scene, cases, namespace }: { scene: DeskScene; cases: readonly CaseVisual[]; namespace: string }) {
  if (!cases.length) return null
  const id = namespace + '-desk-case', { keyboard } = scene, { inCases } = ids(namespace)
  return <g data-layer="case-surface">
    <defs>
      <linearGradient id={id + '-light'} x1={0} y1={0} x2={1} y2={1}><stop offset={0} stopColor="#FFFFFF" stopOpacity={.34} /><stop offset={.45} stopColor="#FFFFFF" stopOpacity={.06} />
        <stop offset={.55} stopColor="#000000" stopOpacity={0} /><stop offset={1} stopColor="#000000" stopOpacity={.12} /></linearGradient>
      <clipPath id={inCases}>{cases.map((item, index) => <path key={index} d={item.body.outer} clipRule="evenodd" />)}</clipPath>
      <filter id={id + '-rim-blur'} filterUnits="userSpaceOnUse" {...box(keyboard, -1)} colorInterpolationFilters="sRGB"><feGaussianBlur stdDeviation={.035} /></filter>
      <path id={id + '-rim'} fillRule="evenodd" d={frame(larger(keyboard, 1)) + scene.caseShape} />
    </defs>
    {cases.map((item, index) => <path key={index} d={item.body.inner} fill={`url(#${id}-light)`} />)}
    {/* What lies outside, moved a little inwards and blurred: light from the upper left, dark from the lower right. */}
    <g data-desk-rim="" clipPath={`url(#${inCases})`}>
      <g filter={`url(#${id}-rim-blur)`} opacity={.5} fill="#FFFFFF"><use href={`#${id}-rim`} transform="translate(.042 .054)" /></g>
      <g filter={`url(#${id}-rim-blur)`} opacity={.3} fill="#000000"><use href={`#${id}-rim`} transform="translate(-.042 -.054)" /></g>
    </g>
    <Grain id={id + '-grain'} namespace={namespace} area={keyboard} opacity={DESK_SURFACE.grain.case} clip={inCases} />
  </g>
}

/** Of the keys, right below them: on their case or on the mat, and on the plates of the groups there. */
export function KeyShadows({ scene, cases, namespace }: { scene: DeskScene; cases: readonly CaseVisual[]; namespace: string }) {
  const id = namespace + '-desk-key-shadow', { keyboard } = scene, { inCases, looseKeys } = ids(namespace)
  return <g data-layer="key-shadows">
    {scene.keyShape && <>
      {/* A case is higher than the keys that lie on the mat beside it. */}
      {cases.length > 0 && <clipPath id={id + '-outside'}><path clipRule="evenodd" d={frame(larger(keyboard, 2)) + scene.caseShape} /></clipPath>}
      <g clipPath={cases.length ? `url(#${id}-outside)` : undefined}><Shadow name="keys" shapeId={looseKeys} on={scene.matColor} reach={keyboard} /></g>
    </>}
    {cases.length > 0 && <><defs><path id={id} d={scene.allKeyShape} /></defs>
      <g clipPath={`url(#${inCases})`}><Shadow name="keysInCase" shapeId={id} on={cases[0].plate.fill} reach={keyboard} /></g></>}
  </g>
}

/** Of the bases and the boards, right below them. */
export function PlateShadows({ scene, cases, namespace }: { scene: DeskScene; cases: readonly CaseVisual[]; namespace: string }) {
  const { plates, loosePlates } = ids(namespace)
  if (!scene.plateShape && !scene.loosePlateShape) return null
  return <g data-layer="plate-shadows">
    {scene.plateShape && <Shadow name="plates" shapeId={plates} on={cases[0]?.plate.fill ?? scene.matColor} reach={scene.keyboard} />}
    {scene.loosePlateShape && <Shadow name="plates" shapeId={loosePlates} on={scene.matColor} reach={scene.keyboard} />}
  </g>
}

/** Of the knobs and balls, on whatever is around them: the case, the mat, and the keys they reach over. */
export function PartShadows({ scene, cases, namespace }: { scene: DeskScene; cases: readonly CaseVisual[]; namespace: string }) {
  const { parts, looseParts } = ids(namespace)
  if (!scene.partShape && !scene.loosePartShape) return null
  return <g data-layer="part-shadows">
    {scene.partShape && <Shadow name="parts" shapeId={parts} on={cases[0]?.plate.fill ?? scene.matColor} reach={scene.keyboard} />}
    {scene.loosePartShape && <Shadow name="parts" shapeId={looseParts} on={scene.matColor} reach={scene.keyboard} />}
  </g>
}

/** Over the knobs: metal, brighter at the upper left, in the light that the keys are in. Balls are darker all around the lower right. */
export function PartSurface({ parts, namespace }: { parts: LayoutVisualModel['parts']; namespace: string }) {
  const shown = parts.filter(part => part.shape === 'round')
  if (!shown.length) return null
  const shine = namespace + '-desk-part-shine', ball = namespace + '-desk-ball-shade'
  return <g data-layer="part-surface">
    <defs><linearGradient id={shine} x1={.15} y1={.1} x2={.85} y2={.9}><stop offset={0} stopColor="#FFFFFF" stopOpacity={.5} />
      <stop offset={.5} stopColor="#FFFFFF" stopOpacity={0} /><stop offset={.5} stopColor="#000000" stopOpacity={0} /><stop offset={1} stopColor="#000000" stopOpacity={.24} /></linearGradient>
      {shown.some(part => part.kind === 'trackball') && <radialGradient id={ball} cx={.36} cy={.34} r={.72}><stop offset={0} stopColor="#FFFFFF" stopOpacity={.35} />
        <stop offset={.45} stopColor="#FFFFFF" stopOpacity={0} /><stop offset={.45} stopColor="#000000" stopOpacity={0} /><stop offset={1} stopColor="#000000" stopOpacity={.42} /></radialGradient>}</defs>
    {shown.map(part => <circle key={part.id} cx={at(part.center.x)} cy={at(part.center.y)} r={at(part.radius)} fill={`url(#${part.kind === 'trackball' ? ball : shine})`} />)}
  </g>
}

/** Over the keys and below their legends: each a little lighter or darker than the next, and the grain, but not on jewels. */
export function KeySurface({ scene, namespace }: { scene: DeskScene; namespace: string }) {
  const id = namespace + '-desk-key', { vary, slope } = DESK_KEY_TONE
  const gradient = (level: number) => `${id}-${(level + 1) * 4}`
  return <g data-layer="key-surface">
    <defs>{[...new Set(scene.keyTops.map(top => top.level))].sort((a, b) => a - b).map(level => {
      // White above 0 and black below it, so that a colour keeps its hue.
      const from = level * vary + slope, to = level * vary - slope, middle = from / (from - to)
      return <linearGradient key={level} id={gradient(level)} x1={0} y1={0} x2={1} y2={1}>
        <stop offset={0} stopColor="#FFFFFF" stopOpacity={at(from)} /><stop offset={at(middle)} stopColor="#FFFFFF" stopOpacity={0} />
        <stop offset={at(middle)} stopColor="#000000" stopOpacity={0} /><stop offset={1} stopColor="#000000" stopOpacity={at(-to)} /></linearGradient>
    })}</defs>
    <g data-desk-key-tones="">{scene.keyTops.map((top, index) => <path key={index} d={top.d} fill={`url(#${gradient(top.level)})`} />)}</g>
    {scene.plainKeyShape && <><clipPath id={id + '-clip'}><path d={scene.plainKeyShape} /></clipPath>
      <Grain id={id + '-grain'} namespace={namespace} area={scene.keyboard} opacity={DESK_SURFACE.grain.keys} clip={id + '-clip'} /></>}
  </g>
}

/** From above, the buttons at the top: in half widths and half lengths from the middle. */
const MOUSE_OUTLINE = [[0, -1], [.66, -1, .95, -.88, .95, -.42], [.95, -.12, 1, .05, 1, .32], [1, .74, .62, 1, 0, 1],
  [-.62, 1, -1, .74, -1, .32], [-1, .05, -.95, -.12, -.95, -.42], [-.95, -.88, -.66, -1, 0, -1]]

const mousePlace = (bounds: Bounds) => `translate(${at((bounds.minX + bounds.maxX) / 2)} ${at((bounds.minY + bounds.maxY) / 2)})`

export function DeskMouse({ mouse, matColor, namespace }: { mouse: NonNullable<DeskScene['mouse']>; matColor: string; namespace: string }) {
  const { bounds, color } = mouse
  const halfWidth = (bounds.maxX - bounds.minX) / 2, halfLength = (bounds.maxY - bounds.minY) / 2
  const outline = (inset: number) => MOUSE_OUTLINE.map((points, index) => (index ? 'C' : 'M')
    + points.map((value, i) => at(value * (i % 2 ? halfLength - inset : halfWidth - inset))).join(' ')).join('') + 'Z'
  const shape = ids(namespace).mouse, surface = namespace + '-desk-mouse-surface', shine = namespace + '-desk-mouse-shine'
  const line = mixColor(color, '#000000', .42), lit = mixColor(color, '#FFFFFF', .5)
  const seamY = -.1 * halfLength, seam = `M${at(-.93 * halfWidth)} ${at(seamY)}Q0 ${at(seamY + .5)} ${at(.93 * halfWidth)} ${at(seamY)}`
  const wheelY = -.56 * halfLength
  const own = { minX: -halfWidth, minY: -halfLength, maxX: halfWidth, maxY: halfLength }
  return <g data-layer="mouse" transform={mousePlace(bounds)}>
    <defs>
      <path id={shape} d={outline(0)} /><clipPath id={shape + '-clip'}><path d={outline(.05)} /></clipPath>
      <linearGradient id={surface} x1={.1} y1={0} x2={.9} y2={1}><stop offset={0} stopColor={mixColor(color, '#FFFFFF', .22)} />
        <stop offset={.5} stopColor={color} /><stop offset={1} stopColor={mixColor(color, '#000000', .2)} /></linearGradient>
      <radialGradient id={shine} cx={.3} cy={.3} r={.62}>{SOFT_FADE.map(([offset, left]) => <stop key={offset} offset={offset} stopColor="#FFFFFF" stopOpacity={at(.42 * left)} />)}</radialGradient>
    </defs>
    <Shadow name="mouse" shapeId={shape} on={matColor} reach={own} />
    <use href={'#' + shape} fill={mixColor(color, '#000000', .3)} />
    <path d={outline(.03)} fill={lit} transform="translate(-.012 -.016)" />
    <path d={outline(.05)} fill={`url(#${surface})`} />
    <path d={outline(.05)} fill={`url(#${shine})`} />
    <Grain id={shape + '-grain'} namespace={namespace} area={own} opacity={DESK_SURFACE.grain.mouse} clip={shape + '-clip'} />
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
