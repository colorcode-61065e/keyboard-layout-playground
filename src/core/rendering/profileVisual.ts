import type { StandardKeycapProfile } from '../model/layout'
import { mixColor } from './color'
import { DEFAULT_RENDER_TOKENS } from './tokens'
import type { BaseReliefVisual, ConcaveSphericalVisual, KeySilhouette, LightDirection, ProfileVisualSpec, RenderTokens, StandardTopVisual, TopHighlightSpec, TopHighlightVisual } from './types'

export function resolveProfileVisual(profile: StandardKeycapProfile, row?: number, tokens: RenderTokens = DEFAULT_RENDER_TOKENS): ProfileVisualSpec {
  const base = tokens.profiles[profile]
  const effectiveRow = resolveEffectiveProfileRow(profile, row, tokens)
  const override = effectiveRow === undefined ? undefined : tokens.rows[profile]?.[effectiveRow]
  return { ...base, ...override }
}
export function resolveEffectiveProfileRow(profile: StandardKeycapProfile, row?: number,
  tokens: RenderTokens = DEFAULT_RENDER_TOKENS): number | undefined {
  if (tokens.profiles[profile].rowMode !== 'sculpted') return undefined
  const candidate = row === undefined ? tokens.profileRowFallbacks[profile] : row
  return Number.isInteger(candidate) && tokens.rows[profile]?.[candidate!] !== undefined ? candidate : undefined
}
export function normalizeLightDirection(direction: LightDirection): LightDirection {
  const length = Math.hypot(direction.x, direction.y)
  return length === 0 ? { x: -Math.SQRT1_2, y: -Math.SQRT1_2 } : { x: direction.x / length, y: direction.y / length }
}
export function gradientEndpoints(direction: LightDirection) {
  const unit = normalizeLightDirection(direction)
  const scale = .5 / Math.max(Math.abs(unit.x), Math.abs(unit.y))
  return { start: { x: .5 + unit.x * scale, y: .5 + unit.y * scale },
    end: { x: .5 - unit.x * scale, y: .5 - unit.y * scale } }
}
export function computeBaseRelief(baseColor: string, faceShape: KeySilhouette, lowProfile: boolean, tokens: RenderTokens): BaseReliefVisual {
  if (lowProfile && tokens.baseRelief.lowProfileMode === 'lower-wall') return {
    kind: 'lower-wall', faceShape, thicknessShape: faceShape,
    offset: { x: tokens.baseRelief.depthX, y: tokens.baseRelief.depthY },
    shadowColor: mixColor(baseColor, '#000000', tokens.baseRelief.shadowStrength),
  }
  const direction = normalizeLightDirection(tokens.lighting.direction)
  return {
    kind: 'offset',
    shadowOffset: { x: -direction.x * tokens.baseRelief.depth, y: -direction.y * tokens.baseRelief.depth },
    highlightOffset: { x: direction.x * tokens.baseRelief.depth, y: direction.y * tokens.baseRelief.depth },
    shadowColor: mixColor(baseColor, '#000000', tokens.baseRelief.shadowStrength),
    highlightColor: mixColor(baseColor, '#FFFFFF', tokens.baseRelief.highlightStrength),
  }
}
export function computeLckConcavity(topColor: string, tokens: RenderTokens): ConcaveSphericalVisual {
  const spec = tokens.lckConcavity
  const halfSpread = Math.max(0, Math.min(1, spec.spread)) / 2
  return { kind: 'concave-spherical', gradient: gradientEndpoints(tokens.lighting.direction), stops: [
    { offset: 0, color: mixColor(topColor, '#000000', spec.shadowStrength) },
    { offset: .5 - halfSpread, color: mixColor(topColor, '#000000', spec.shadowStrength * spec.innerStrengthRatio) },
    { offset: .5, color: topColor },
    { offset: .5 + halfSpread, color: mixColor(topColor, '#FFFFFF', spec.highlightStrength * spec.innerStrengthRatio) },
    { offset: 1, color: mixColor(topColor, '#FFFFFF', spec.highlightStrength) },
  ] }
}

/** Offset a copy behind the unchanged solid face, leaving only the light-facing edge visible. */
export function computeTopHighlight(shape: StandardTopVisual, color: string, spec: TopHighlightSpec,
  light: LightDirection): TopHighlightVisual | undefined {
  const strength = Math.max(0, Math.min(1, spec.strength))
  const width = Math.max(0, spec.width)
  if (strength === 0 || width === 0) return undefined
  const direction = normalizeLightDirection(light)
  return { shape, color: mixColor(color, '#FFFFFF', strength), strength, direction, width,
    offset: { x: direction.x * width, y: direction.y * width } }
}
