import type { KeyShape, Point } from '../model/geometry'
import type { KeycapStyle } from '../model/layout'
import { mixColor, resolveRenderColor } from './color'
import { gradientEndpoints, normalizeLightDirection } from './profileVisual'
import { computeSilhouette, primaryVisualBounds } from './silhouette'
import { DEFAULT_RENDER_TOKENS } from './tokens'
import type { JewelKeyVisualModel, JewelReflectionSpec, JewelReflectionVisual, LightDirection, RenderTokens, RimLightingVisual } from './types'

const OBJECT_BOUNDING_BOX_EDGE_RADIUS = .5

/** Shared reflection calculation for the frozen preset and the current visual. */
function reflection(spec: JewelReflectionSpec, stoneCenter: Point, radiusX: number, radiusY: number,
  light: LightDirection): JewelReflectionVisual | undefined {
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
    color: '#FFFFFF', opacity,
    surface: spec.fade ? { kind: 'spherical', color: '#FFFFFF', center: { x: .5, y: .5 },
      radius: OBJECT_BOUNDING_BOX_EDGE_RADIUS,
      stops: [{ offset: 0, color: '#FFFFFF', opacity },
        { offset: spec.fade.midOffset, color: '#FFFFFF', opacity: opacity * spec.fade.midOpacity },
        { offset: 1, color: '#FFFFFF', opacity: 0 }] } : undefined }
}

function rimLighting(spec: RenderTokens['jewel']['goldRim'], direction: LightDirection): RimLightingVisual | undefined {
  const highlightStrength = Math.max(0, Math.min(1, spec.highlightStrength))
  const shadowStrength = Math.max(0, Math.min(1, spec.shadowStrength))
  if (highlightStrength === 0 && shadowStrength === 0) return undefined
  const highlightColor = mixColor(spec.baseColor, '#FFFFFF', highlightStrength)
  const shadowColor = mixColor(spec.baseColor, '#000000', shadowStrength)
  return { direction, highlightColor, shadowColor, highlightStrength, shadowStrength,
    gradient: gradientEndpoints(direction),
    stops: [{ offset: 0, color: highlightColor }, { offset: .5, color: spec.baseColor }, { offset: 1, color: shadowColor }] }
}

export function computeJewelKeyVisual(shape: KeyShape, style: Extract<KeycapStyle, { profile: 'JEWEL' }>, tokens: RenderTokens = DEFAULT_RENDER_TOKENS): JewelKeyVisualModel {
  const spec = tokens.jewel
  const primaryOuter = primaryVisualBounds(shape, spec.capInset, spec.capInset)
  const inset = spec.capInset + spec.baseInnerInset
  const baseColor = resolveRenderColor(style.baseColor, tokens.colors.jewelBase)
  const stoneColor = resolveRenderColor(style.stoneColor, tokens.colors.jewelStone)
  const diameter = Math.min(primaryOuter.maxX - primaryOuter.minX, primaryOuter.maxY - primaryOuter.minY) * spec.stoneDiameterRatio
  const stoneCenter = { x: shape.primary.width / 2 + spec.stoneOffsetX, y: shape.primary.height / 2 + spec.stoneOffsetY + spec.contentShiftY }
  const radiusX = diameter / 2
  const radiusY = diameter * spec.stoneVerticalScale / 2
  const lightDirection = normalizeLightDirection(tokens.lighting.direction)
  return { kind: 'jewel', primaryOuter, primaryTop: primaryVisualBounds(shape, inset, inset),
    outer: computeSilhouette(shape, spec.capInset, spec.capInset, spec.baseOuterRadius),
    top: computeSilhouette(shape, inset, inset, spec.baseInnerRadius),
    baseColor, topColor: mixColor(baseColor.value, '#FFFFFF', tokens.surface.jewelTopLighten), stoneColor,
    rim: { color: spec.goldRim.baseColor, width: spec.goldRimWidth, lighting: rimLighting(spec.goldRim, lightDirection),
      silhouette: computeSilhouette(shape, inset, inset, spec.baseInnerRadius, spec.contentShiftY) },
    stone: { center: stoneCenter, radiusX, radiusY, lightDirection,
      surface: { kind: 'spherical', color: stoneColor.value, radius: tokens.surface.stoneGradientRadius,
        center: { x: tokens.surface.stoneFocusX, y: tokens.surface.stoneFocusY },
        stops: [{ offset: 0, color: mixColor(stoneColor.value, '#FFFFFF', spec.stoneHighlightStrength) },
          { offset: tokens.surface.stoneMidStop, color: stoneColor.value },
          { offset: 1, color: mixColor(stoneColor.value, '#000000', spec.stoneShadowStrength) }] },
      gloss: reflection(spec.gloss, stoneCenter, radiusX, radiusY, lightDirection),
      specular: reflection(spec.specular, stoneCenter, radiusX, radiusY, lightDirection) } }
}
