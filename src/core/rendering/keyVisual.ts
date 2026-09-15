import { normalizeDegrees } from '../geometry/angle'
import type { KeyShape } from '../model/geometry'
import type { Key, KeycapStyle } from '../model/layout'
import { darkenBaseColor, mixColor, resolveRenderColor } from './color'
import { computeJewelKeyVisual } from './jewelVisual'
import { computeLegendLayout } from './legendLayout'
import { computeBaseRelief, computeLckConcavity, computeTopHighlight, resolveProfileVisual } from './profileVisual'
import { computeSilhouette, primaryVisualBounds } from './silhouette'
import { computeSteppedVisual, primaryVisualShape } from './steppedVisual'
import { DEFAULT_RENDER_TOKENS } from './tokens'
import type { GroupKeyTheme, KeyVisualModel, RenderTokens, ResolvedColor, StandardKeyVisualModel, StandardTopVisual, StandardSurfaceReliefVisual } from './types'

export function computeStandardKeyVisual(shape: KeyShape, style: Exclude<KeycapStyle, { profile: 'JEWEL' }>,
  tokens: RenderTokens = DEFAULT_RENDER_TOKENS, displayColor?: ResolvedColor): StandardKeyVisualModel {
  const profile = resolveProfileVisual(style.profile, style.profileRow, tokens)
  const { capInset, topInsetX, topInsetY, topShiftY } = profile
  const topColor = displayColor ?? resolveRenderColor(style.color, tokens.colors.standard)
  const sameColorBase = style.profile === 'DOYS' || style.profile === 'LAK' || style.profile === 'LCK'
  const baseColor = sameColorBase ? topColor.value : darkenBaseColor(topColor.value, tokens.surface.baseShadowAmount)
  const stepped = computeSteppedVisual(shape, topColor.value, baseColor, capInset, profile.outerRadius, tokens)
  const profileShape = primaryVisualShape(shape, stepped)
  const candidate = primaryVisualBounds(shape, capInset + topInsetX, capInset + topInsetY, topShiftY)
  const outer = computeSilhouette(shape, capInset, capInset, profile.outerRadius)
  const width = candidate.maxX - candidate.minX, height = candidate.maxY - candidate.minY
  const center = { x: (candidate.minX + candidate.maxX) / 2, y: (candidate.minY + candidate.maxY) / 2 }
  const radius = Math.min(width, height) / 2
  const roundedTop = style.profile === 'DOYS' || style.profile === 'LCK'
  const top = roundedTop
    ? width === height
      ? { kind: 'circle' as const, center, radius }
      : { kind: 'capsule' as const, bounds: candidate, radius, orientation: width > height ? 'horizontal' as const : 'vertical' as const }
    : { kind: 'silhouette' as const, silhouette: computeSilhouette(profileShape, capInset + topInsetX, capInset + topInsetY, profile.topRadius, topShiftY) }
  let visibleTop: StandardTopVisual = top
  let visibleBounds = candidate
  let relief: StandardSurfaceReliefVisual | undefined = profile.surfaceRelief === 'concave-spherical'
    ? computeLckConcavity(topColor.value, tokens) : undefined
  const raised = tokens.raisedRelief
  if (profile.surfaceRelief === 'raised') {
    // Keep the face contained even on tiny valid Formal shapes; never expand geometry.
    const inset = Math.max(0, Math.min(raised.faceInset, width / 2, height / 2))
    const offsetY = Math.max(-inset, Math.min(inset, raised.faceOffsetY))
    visibleBounds = { minX: candidate.minX + inset, maxX: candidate.maxX - inset,
      minY: candidate.minY + inset + offsetY, maxY: candidate.maxY - inset + offsetY }
    const faceRadius = Math.max(0, radius - inset)
    const face: StandardTopVisual = top.kind === 'circle'
      ? { kind: 'circle', center: { x: center.x, y: center.y + offsetY }, radius: faceRadius }
      : top.kind === 'capsule'
        ? { kind: 'capsule', bounds: visibleBounds, radius: faceRadius, orientation: top.orientation }
        : { kind: 'silhouette', silhouette: computeSilhouette(profileShape, capInset + topInsetX + inset,
          capInset + topInsetY + inset, Math.max(0, profile.topRadius - inset), topShiftY + offsetY) }
    visibleTop = face
    relief = { kind: 'raised', bodyShape: top, faceShape: face, bodyBounds: candidate,
      faceBounds: visibleBounds, faceInset: inset, faceOffset: { x: 0, y: offsetY },
      depth: inset - offsetY, wallColor: mixColor(topColor.value, '#000000', raised.wallShadowStrength),
      faceColor: topColor.value,
      highlight: computeTopHighlight(face, topColor.value,
        { strength: raised.highlightStrength, width: raised.highlightWidth }, tokens.lighting.direction) }
  }
  return { kind: 'standard', profile, topColor, baseColor, baseOutline: { ...tokens.baseOutline },
    baseRelief: computeBaseRelief(baseColor, outer, sameColorBase || style.profile === 'CHICKLET' || style.profile === 'FLAT', tokens),
    outer,
    top: visibleTop,
    primaryOuter: primaryVisualBounds(shape, capInset, capInset),
    primaryTop: visibleBounds,
    frontTop: candidate,
    topHighlight: profile.surfaceRelief === 'none' ? computeTopHighlight(visibleTop, topColor.value,
      style.profile === 'CHICKLET' || style.profile === 'FLAT' ? tokens.topHighlights.lowProfile : tokens.topHighlights.standard,
      tokens.lighting.direction) : undefined,
    relief,
    ...(stepped === undefined ? {} : { stepped }) }
}
/** Requires valid Formal geometry. Never synthesizes a missing Secondary. */
export function computeKeyVisual(key: Key, tokens: RenderTokens = DEFAULT_RENDER_TOKENS,
  groupTheme?: GroupKeyTheme): KeyVisualModel {
  const body = key.keycapStyle.profile === 'JEWEL'
    ? computeJewelKeyVisual(key.shape, key.keycapStyle, tokens, groupTheme?.jewel)
    : computeStandardKeyVisual(key.shape, key.keycapStyle, tokens, groupTheme?.surfaceColor)
  return { id: key.id, position: { ...key.position }, rotation: normalizeDegrees(key.rotation), body,
    legends: computeLegendLayout(key.legend, body.primaryTop, body.primaryOuter, tokens,
      body.kind === 'standard' ? body.frontTop : body.primaryTop, groupTheme?.textColor) }
}
