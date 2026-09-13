import type { KeyShape, Point } from '../model/geometry'
import type { KeycapStyle } from '../model/layout'
import { mixColor, resolveRenderColor } from './color'
import { gradientEndpoints, normalizeLightDirection } from './profileVisual'
import { computeSilhouette, primaryVisualBounds } from './silhouette'
import { computeSteppedVisual, primaryVisualShape } from './steppedVisual'
import { DEFAULT_RENDER_TOKENS } from './tokens'
import type { GroupKeyTheme, JewelKeyVisualModel, JewelReflectionSpec, JewelReflectionVisual, LightDirection, RenderTokens, RimLightingVisual } from './types'

const OBJECT_BOUNDING_BOX_EDGE_RADIUS = .5

/** Shared reflection calculation for the frozen preset and the current visual. */
function reflection(spec: JewelReflectionSpec, stoneCenter: Point, radiusX: number, radiusY: number,
  light: LightDirection, color = '#FFFFFF'): JewelReflectionVisual | undefined {
  const opacity = Math.max(0, Math.min(1, spec.strength))
  const majorSize = Math.max(0, spec.majorSize)
  const aspectRatio = Math.max(0, spec.aspectRatio)
  if (opacity === 0 || majorSize === 0 || aspectRatio === 0) return undefined
  const center = { x: stoneCenter.x + light.x * radiusX * spec.radialOffset,
    y: stoneCenter.y + light.y * radiusY * spec.radialOffset }
  const radial = { x: center.x - stoneCenter.x, y: center.y - stoneCenter.y }
  // A zero offset has no radial vector; use the light direction as a stable fallback.
  const direction = radial.x === 0 && radial.y === 0 ? light : radial
  const tangent = { x: -direction.y, y: direction.x }
  return { center, radiusX: radiusX * majorSize,
    radiusY: spec.orientation === 'tangent' ? radiusX * majorSize * aspectRatio : radiusY * (majorSize * aspectRatio),
    orientation: spec.orientation === 'tangent' ? Math.atan2(tangent.y, tangent.x) * 180 / Math.PI : undefined,
    color, opacity,
    surface: spec.fade ? { kind: 'spherical', color, center: { x: .5, y: .5 },
      radius: OBJECT_BOUNDING_BOX_EDGE_RADIUS,
      stops: [{ offset: 0, color, opacity },
        { offset: spec.fade.midOffset, color, opacity: opacity * spec.fade.midOpacity },
        { offset: 1, color, opacity: 0 }] } : undefined }
}

function rimLighting(spec: RenderTokens['jewel']['goldRim'], direction: LightDirection,
  baseColor = spec.baseColor): RimLightingVisual | undefined {
  const highlightStrength = Math.max(0, Math.min(1, spec.highlightStrength))
  const shadowStrength = Math.max(0, Math.min(1, spec.shadowStrength))
  if (highlightStrength === 0 && shadowStrength === 0) return undefined
  const highlightColor = mixColor(baseColor, '#FFFFFF', highlightStrength)
  const shadowColor = mixColor(baseColor, '#000000', shadowStrength)
  return { direction, highlightColor, shadowColor, highlightStrength, shadowStrength,
    gradient: gradientEndpoints(direction),
    stops: [{ offset: 0, color: highlightColor }, { offset: .5, color: baseColor }, { offset: 1, color: shadowColor }] }
}

export function computeJewelKeyVisual(shape: KeyShape, style: Extract<KeycapStyle, { profile: 'JEWEL' }>,
  tokens: RenderTokens = DEFAULT_RENDER_TOKENS, theme?: GroupKeyTheme['jewel']): JewelKeyVisualModel {
  const spec = tokens.jewel
  const primaryOuter = primaryVisualBounds(shape, spec.capInset, spec.capInset)
  const inset = spec.capInset + spec.baseInnerInset
  const baseColor = theme?.baseColor ?? resolveRenderColor(style.baseColor, tokens.colors.jewelBase)
  const stoneColor = theme?.stoneColor ?? resolveRenderColor(style.stoneColor, tokens.colors.jewelStone)
  const rimColor = theme?.rimColor ?? spec.goldRim.baseColor
  const stepped = computeSteppedVisual(shape, baseColor.value, baseColor.value,
    spec.capInset, spec.baseOuterRadius, tokens)
  const profileShape = primaryVisualShape(shape, stepped)
  const outer = computeSilhouette(shape, spec.capInset, spec.capInset, spec.baseOuterRadius)
  const diameter = Math.min(primaryOuter.maxX - primaryOuter.minX, primaryOuter.maxY - primaryOuter.minY) * spec.stoneDiameterRatio
  const stoneCenter = { x: shape.primary.width / 2 + spec.stoneOffsetX, y: shape.primary.height / 2 + spec.stoneOffsetY + spec.contentShiftY }
  const radiusX = diameter / 2
  const radiusY = diameter * spec.stoneVerticalScale / 2
  const lightDirection = normalizeLightDirection(tokens.lighting.direction)
  return { kind: 'jewel', primaryOuter, primaryTop: primaryVisualBounds(shape, inset, inset),
    outer,
    ...(spec.outerOutline === true ? { outerOutline: { shape: outer, ...tokens.baseOutline } } : {}),
    top: computeSilhouette(profileShape, inset, inset, spec.baseInnerRadius),
    baseColor, topColor: mixColor(baseColor.value, '#FFFFFF', tokens.surface.jewelTopLighten), stoneColor,
    rim: { color: rimColor, width: spec.goldRimWidth, lighting: rimLighting(spec.goldRim, lightDirection, rimColor),
      silhouette: computeSilhouette(profileShape, inset, inset, spec.baseInnerRadius, spec.contentShiftY) },
    stone: { center: stoneCenter, radiusX, radiusY, lightDirection,
      surface: { kind: 'spherical', color: stoneColor.value, radius: tokens.surface.stoneGradientRadius,
        center: { x: tokens.surface.stoneFocusX, y: tokens.surface.stoneFocusY },
        stops: [{ offset: 0, color: mixColor(stoneColor.value, '#FFFFFF', spec.stoneHighlightStrength) },
          { offset: tokens.surface.stoneMidStop, color: stoneColor.value },
          { offset: 1, color: mixColor(stoneColor.value, '#000000', spec.stoneShadowStrength) }] },
      gloss: reflection(spec.gloss, stoneCenter, radiusX, radiusY, lightDirection, theme?.glossColor),
      specular: reflection(spec.specular, stoneCenter, radiusX, radiusY, lightDirection, theme?.specularColor) },
    ...(stepped === undefined ? {} : { stepped }) }
}
