import type { FontVerticalMetrics } from './textBaseline'
import type { FontWidths } from './textWidth'
import type { Bounds } from '../geometry/rect'
import type { Point } from '../model/geometry'
import type { PartLayer } from '../model/items'
import type { LegendPosition, PartKind, StandardKeycapProfile } from '../model/layout'

export interface ProfileVisualSpec {
  capInset: number
  topInsetX: number
  topInsetY: number
  topShiftY: number
  outerRadius: number
  topRadius: number
  surface: 'plain' | 'flat' | 'cylindrical' | 'spherical'
  surfaceRelief: 'none' | 'raised' | 'concave-spherical'
  rowMode: 'uniform' | 'sculpted'
}
export interface JewelReflectionSpec {
  strength: number
  /** Major radius relative to stone radiusX. */
  majorSize: number
  /** Minor/major ratio; stone-aligned mode also applies stone vertical scale. */
  aspectRatio: number
  radialOffset: number
  orientation: 'stone-aligned' | 'tangent'
  /** Opacity at a normalized radius; edge always fades to zero. Omit for solid fill. */
  fade?: { midOffset: number; midOpacity: number }
}
export interface JewelReflectionVisual {
  center: Point
  radiusX: number
  radiusY: number
  /** Local clockwise degrees, derived in Pure. Absent for stone-aligned reflections. */
  orientation?: number
  color: string
  opacity: number
  surface?: SurfaceVisual
}
export interface JewelVisualSpec {
  /** Visual-only switch; enabled by the Phase 8A Final Baseline. */
  outerOutline?: boolean
  capInset: number
  baseOuterRadius: number
  baseInnerInset: number
  baseInnerRadius: number
  goldRimWidth: number
  goldRim: { baseColor: string; highlightStrength: number; shadowStrength: number }
  stoneDiameterRatio: number
  stoneVerticalScale: number
  stoneOffsetX: number
  stoneOffsetY: number
  stoneHighlightStrength: number
  stoneShadowStrength: number
  contentShiftY: number
  specular: JewelReflectionSpec
  gloss: JewelReflectionSpec
}
export interface OutlineSpec { width: number; color: string; opacity: number }
export interface LightDirection { x: number; y: number }
export interface BaseReliefSpec {
  // Kept as a tokenized strategy so fixed visual presets can share the same Pure path.
  lowProfileMode: 'lower-wall' | 'offset'
  depthX: number
  depthY: number
  // Retained lighting relief for DCS / OEM / DSA / SA.
  depth: number
  shadowStrength: number
  highlightStrength: number
}
export interface TopHighlightSpec { strength: number; width: number }
export interface TopHighlightVisual extends TopHighlightSpec {
  shape: StandardTopVisual
  color: string
  direction: LightDirection
  offset: Point
}
export interface RaisedReliefSpec {
  mode: 'body-face'
  faceInset: number
  faceOffsetY: number
  wallShadowStrength: number
  highlightStrength: number
  highlightWidth: number
}
export interface LckConcavitySpec {
  shadowStrength: number
  highlightStrength: number
  innerStrengthRatio: number
  spread: number
}
export interface SteppedVisualSpec {
  depthX: number
  depthY: number
  wallShadowStrength: number
}
export interface GroupVisualSpec {
  paddingX: number
  paddingTop: number
  paddingBottom: number
  cornerRadius: number
  strokeWidth: number
  strokeOpacity: number
  labelInsetX: number
  labelInsetY: number
  labelFontSize: number
  /** A name too long for its group is drawn smaller, down to this. */
  labelMinFontSize: number
}
export interface RenderTokens {
  baseOutline: OutlineSpec
  lighting: { direction: LightDirection }
  baseRelief: BaseReliefSpec
  profiles: Record<StandardKeycapProfile, ProfileVisualSpec>
  rows: Partial<Record<StandardKeycapProfile, Record<number, { topShiftY: number }>>>
  /** Renderer-only fallback. An empty map preserves the pre-fallback Baseline behavior. */
  profileRowFallbacks: Partial<Record<StandardKeycapProfile, number>>
  jewel: JewelVisualSpec
  topHighlights: { standard: TopHighlightSpec; lowProfile: TopHighlightSpec }
  raisedRelief: RaisedReliefSpec
  lckConcavity: LckConcavitySpec
  stepped: SteppedVisualSpec
  group: GroupVisualSpec
  colors: { standard: string; jewelBase: string; jewelStone: string; legend: string; background: string; group: string; tag: string }
  legend: FontVerticalMetrics & { verticalOffsetEm?: number; widths?: FontWidths; padding: number; frontHorizontalPadding: number; frontPadding: number; lineHeight: number; fontFamily: string; fontWeight: number; fontStyle: 'normal' }
  // Provisional visual tuning only; never persisted.
  surface: { baseShadowAmount: number; jewelTopLighten: number; stoneFocusX: number; stoneFocusY: number; stoneMidStop: number;
    stoneGradientRadius: number }
}
export interface ResolvedColor { value: string; usedFallback: boolean }
/** Rounded silhouette of one key, not a general drawing tree. Multiple contours allow disjoint Secondary. */
export interface KeySilhouette {
  contours: Point[][]
  radius: number
  roundedContours: { entry: Point; corner: Point; exit: Point }[][]
}
export interface SteppedVisual {
  lowerShape: KeySilhouette
  lowerColor: string
  upperShape: KeySilhouette
  upperColor: string
  stepWall?: { shape: KeySilhouette; color: string; offset: Point }
}
export interface SurfaceVisual {
  kind: ProfileVisualSpec['surface']
  color: string
  center: Point
  radius: number
  stops: { offset: number; color: string; opacity?: number }[]
}
export interface LegendLayout {
  position: LegendPosition
  x: number
  blockTop: number
  blockHeight: number
  fontSize: number
  textAnchor: 'start' | 'middle' | 'end'
  color: ResolvedColor
  /** The middle of each line; its baseline is computed when it is drawn (textBaseline.ts). */
  lines: { text: string; centerY: number }[]
  fontMetrics: FontVerticalMetrics
  fontFamily: string
  fontWeight: number
  fontStyle: 'normal'
}
export type StandardTopVisual =
  | { kind: 'silhouette'; silhouette: KeySilhouette }
  | { kind: 'circle'; center: Point; radius: number }
  | { kind: 'capsule'; bounds: Bounds; radius: number; orientation: 'horizontal' | 'vertical' }
export interface RaisedReliefVisual {
  kind: 'raised'
  bodyShape: StandardTopVisual
  faceShape: StandardTopVisual
  bodyBounds: Bounds
  faceBounds: Bounds
  faceInset: number
  faceOffset: Point
  // Visible lower wall width, derived from inset - offsetY (not a physical Z dimension).
  depth: number
  wallColor: string
  faceColor: string
  highlight?: TopHighlightVisual
}
export interface ConcaveSphericalVisual {
  kind: 'concave-spherical'
  gradient: { start: Point; end: Point }
  stops: { offset: number; color: string }[]
}
export type StandardSurfaceReliefVisual = RaisedReliefVisual | ConcaveSphericalVisual
export interface OffsetBaseReliefVisual {
  kind: 'offset'
  shadowOffset: Point
  highlightOffset: Point
  shadowColor: string
  highlightColor: string
}
export type BaseReliefVisual = OffsetBaseReliefVisual | {
  kind: 'lower-wall'
  thicknessShape: KeySilhouette
  faceShape: KeySilhouette
  offset: Point
  shadowColor: string
}
export interface StandardKeyVisualModel {
  kind: 'standard'
  baseOutline: OutlineSpec
  profile: ProfileVisualSpec
  outer: KeySilhouette
  top: StandardTopVisual
  primaryOuter: Bounds
  primaryTop: Bounds
  // Original Top candidate keeps the front band stable when a raised face is inset.
  frontTop: Bounds
  topColor: ResolvedColor
  baseColor: string
  baseRelief: BaseReliefVisual
  topHighlight?: TopHighlightVisual
  relief?: StandardSurfaceReliefVisual
  stepped?: SteppedVisual
}
export interface RimLightingVisual {
  direction: LightDirection
  highlightColor: string
  shadowColor: string
  highlightStrength: number
  shadowStrength: number
  gradient: { start: Point; end: Point }
  stops: { offset: number; color: string }[]
}
export interface JewelKeyVisualModel {
  kind: 'jewel'
  outer: KeySilhouette
  outerOutline?: OutlineSpec & { shape: KeySilhouette }
  top: KeySilhouette
  primaryOuter: Bounds
  primaryTop: Bounds
  baseColor: ResolvedColor
  topColor: string
  stoneColor: ResolvedColor
  rim: { color: string; width: number; silhouette: KeySilhouette; lighting?: RimLightingVisual }
  stone: {
    center: Point
    radiusX: number
    radiusY: number
    surface: SurfaceVisual
    lightDirection: LightDirection
    gloss?: JewelReflectionVisual
    specular?: JewelReflectionVisual
  }
  stepped?: SteppedVisual
}
export interface KeyVisualModel {
  id: string
  position: Point
  rotation: number
  body: StandardKeyVisualModel | JewelKeyVisualModel
  legends: LegendLayout[]
}
export interface GroupVisual {
  groupId: string
  bounds: { x: number; y: number; width: number; height: number; radius: number }
  fill: string
  stroke: string
  strokeWidth: number
  strokeOpacity: number
  keyTheme: GroupKeyTheme
  label?: {
    text: string
    x: number
    /** The text hangs from here; its baseline is computed when it is drawn (textBaseline.ts). */
    y: number
    fontSize: number
    fontMetrics: FontVerticalMetrics
    color: string
    fontFamily: string
    fontWeight: number
    fontStyle: 'normal'
    textAnchor: 'start'
  }
}
export interface GroupKeyTheme {
  surfaceColor: ResolvedColor
  textColor: ResolvedColor
  jewel: {
    baseColor: ResolvedColor
    stoneColor: ResolvedColor
    rimColor: string
    glossColor: string
    specularColor: string
  }
}
export interface LegendFontRenderSpec extends FontVerticalMetrics {
  /** Visual-only Key Local Y correction, proportional to the rendered font size. */
  verticalOffsetEm?: number
  /** Left out, those of Arial. */
  widths?: FontWidths
  fontFamily: string
  fontWeight: number
  fontStyle: 'normal'
}
export interface LayoutRenderOptions {
  legendFont?: LegendFontRenderSpec
  tokens?: RenderTokens
  showBackground?: boolean
  showGroups?: boolean
  groupOpacity?: number
  /** Static artwork option. The Formal legend data is never changed. */
  showLegends?: boolean
  /** Left out, parts are 'drawn'. */
  partStyle?: 'drawn' | 'outline'
  /** Left out, boards are drawn. */
  showBoards?: boolean
}
/** A shape with a lit and a shaded edge, as SVG paths in u. */
export interface CaseLevelVisual {
  outer: string
  outerColor: string
  inner: string
  /** The lit edge is `inner` moved by `offset`. */
  litColor: string
  offset: Point
  fill: string
}
export interface CaseVisual {
  /** Of the outermost edge: nothing of the case is drawn outside it. */
  bounds: Bounds
  body: CaseLevelVisual
  plate: CaseLevelVisual
}
interface PartVisualBase {
  id: string
  kind: PartKind
  layer: PartLayer
}
/** A knob or a ball, in World coordinates: turning it changes nothing that is seen. */
type FadeStop = { offset: number; opacity: number }
/**
 * A ball of resin with flakes in it, lit from the upper left. Everything is around the middle of the ball, in u: the
 * grain then stays on the ball while that is moved. `frequency` is of the noise, per u.
 */
export interface BallLook {
  kind: 'ball'
  edgeColor: string
  edgeWidth: number
  body: { center: Point; radius: number; stops: readonly { offset: number; color: string }[] }
  /** Flakes all over, lighter than the ball. A light ball has darker ones as well: `dark.strength` is 0 for the others. */
  grain: { center: Point; radius: number; stops: readonly FadeStop[]; frequency: number; seed: number; light: string; dark: { color: string; strength: number } }
  /** An ellipse that is `squash` as wide toward the light as across it. `amount` of the noise (0 to 1) breaks up its edge, which `contrast` sharpens. */
  highlight: { center: Point; radius: number; squash: number; stops: readonly FadeStop[]; frequency: number; seed: number; amount: number; contrast: number; opacity: number }
  /** What is drawn in place of the grain where its flakes would be smaller than the pixels: as light as it is on average, so that one can go over into the other. */
  smooth: { veil: { color: string; stops: readonly FadeStop[] }; highlight: readonly FadeStop[] }
  core: { center: Point; toLight: number; across: number; opacity: number }
  rim: { radius: number; width: number; from: Point; to: Point; stops: readonly FadeStop[] }
}
export interface RoundPartVisual extends PartVisualBase {
  shape: 'round'
  center: Point
  radius: number
  look:
    | { kind: 'drawn'; topRadius: number; topColor: string; sideColor: string; edgeColor: string; edgeWidth: number; rimColor: string; rimWidth: number }
    | BallLook
    /** For a print: the circle as it is to be cut or measured, and its middle. */
    | { kind: 'outline'; color: string; width: number; markHalf: number }
}
/** The base of a trackball, or a board: in Local coordinates, from its upper left corner. */
export interface PlatePartVisual extends PartVisualBase {
  shape: 'plate'
  position: Point
  rotation: number
  width: number
  height: number
  radius: number
  look: { kind: 'drawn'; fill: string; edgeColor: string; edgeWidth: number } | { kind: 'outline'; color: string; width: number }
  /** The USB port of a board, in the middle of its upper edge. */
  port?: Bounds & { radius: number; fill: string | undefined; edgeColor: string; edgeWidth: number }
  /** In the font of the system, whatever the Legend Font is. */
  label?: { text: string; x: number; y: number; fontSize: number; color: string; font: LegendFontRenderSpec }
}
export type PartVisualModel = RoundPartVisual | PlatePartVisual
export interface LayoutVisualModel {
  keys: KeyVisualModel[]
  parts: PartVisualModel[]
  groups: GroupVisual[]
  /** Only in exported images. */
  cases?: CaseVisual[]
  background: ResolvedColor
  showBackground: boolean
}
