import { resolveRenderColor } from './color'
import { DEFAULT_RENDER_TOKENS } from './tokens'
import type { ResolvedColor } from './types'

export type GroupTextToneVariant = 'strong' | 'deep' | 'dark'

const GROUP_TEXT_TONES: Record<GroupTextToneVariant, { saturationFloor: number; lightness: number }> = {
  strong: { saturationFloor: .72, lightness: .38 },
  deep: { saturationFloor: .78, lightness: .29 },
  dark: { saturationFloor: .66, lightness: .21 },
}

export const PRODUCTION_GROUP_TEXT_TONE = 'deep' as const
export const DEEP_GROUP_TEXT_TONE = GROUP_TEXT_TONES.deep

function rgbToHsl(red: number, green: number, blue: number) {
  const r = red / 255, g = green / 255, b = blue / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const lightness = (max + min) / 2
  if (max === min) return { hue: 0, saturation: 0, lightness }
  const delta = max - min
  const saturation = delta / (1 - Math.abs(2 * lightness - 1))
  const hue = max === r ? 60 * (((g - b) / delta) % 6)
    : max === g ? 60 * ((b - r) / delta + 2) : 60 * ((r - g) / delta + 4)
  return { hue: hue < 0 ? hue + 360 : hue, saturation, lightness }
}

function hslToHex(hue: number, saturation: number, lightness: number): string {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation
  const x = chroma * (1 - Math.abs((hue / 60) % 2 - 1))
  const offset = lightness - chroma / 2
  const [r, g, b] = hue < 60 ? [chroma, x, 0] : hue < 120 ? [x, chroma, 0]
    : hue < 180 ? [0, chroma, x] : hue < 240 ? [0, x, chroma]
      : hue < 300 ? [x, 0, chroma] : [chroma, 0, x]
  return '#' + [r, g, b].map(channel => Math.round((channel + offset) * 255)
    .toString(16).padStart(2, '0')).join('').toUpperCase()
}

/** Deterministic visual-only same-hue derivation. Invalid input uses the existing Group renderer fallback. */
export function deriveGroupTextColor(groupColor: string, tone: GroupTextToneVariant,
  fallback = DEFAULT_RENDER_TOKENS.colors.group): string {
  const resolved = resolveRenderColor(groupColor, fallback).value
  const rgb = [1, 3, 5].map(index => parseInt(resolved.slice(index, index + 2), 16))
  const hsl = rgbToHsl(rgb[0], rgb[1], rgb[2])
  const target = GROUP_TEXT_TONES[tone]
  return hslToHex(hsl.hue, Math.max(hsl.saturation, target.saturationFloor), target.lightness)
}

/** Resolves the production Deep Group Text Color while preserving fallback metadata. */
export function resolveGroupTextColor(groupColor: string,
  fallback = DEFAULT_RENDER_TOKENS.colors.group): ResolvedColor {
  const effective = resolveRenderColor(groupColor, fallback)
  return { value: deriveGroupTextColor(effective.value, PRODUCTION_GROUP_TEXT_TONE, fallback),
    usedFallback: effective.usedFallback }
}
