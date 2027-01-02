import type { KeyLegend, LegendPosition } from '../model/layout'
import { DEFAULT_RENDER_TOKENS } from './tokens'
import type { ResolvedColor } from './types'

const valid = (color: string | undefined): color is string => typeof color === 'string' && color.length === 7 && /^#[0-9a-fA-F]{6}$/.test(color)
export function resolveRenderColor(color: string | undefined, fallback: string): ResolvedColor {
  return valid(color) ? { value: color, usedFallback: false } : { value: fallback, usedFallback: true }
}
export function resolveLegendColor(legend: KeyLegend, position: LegendPosition, fallback = DEFAULT_RENDER_TOKENS.colors.legend): ResolvedColor {
  return resolveRenderColor(legend.colors[position], resolveRenderColor(legend.defaultColor, fallback).value)
}
/** Deterministic sRGB-channel mix; the amount is a visual token, not a color-model contract. */
export function mixColor(color: string, toward: string, amount: number): string {
  return '#' + [1, 3, 5].map(i => {
    const a = parseInt(color.slice(i, i + 2), 16)
    const b = parseInt(toward.slice(i, i + 2), 16)
    return Math.round(a + (b - a) * Math.max(0, Math.min(1, amount))).toString(16).padStart(2, '0')
  }).join('').toUpperCase()
}

/** Lower HSL lightness while retaining hue/saturation.
 * The reduction is capped to 45% of the current lightness so dark colors keep
 * visible chroma instead of collapsing abruptly to black.
 * Input must already be a resolved six-digit color.
 */
export function darkenBaseColor(color: string, amount: number): string {
  const channels = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255)
  const lightness = (Math.min(...channels) + Math.max(...channels)) / 2
  const reduction = Math.min(Math.max(0, Math.min(1, amount)), lightness * .45)
  const target = lightness - reduction
  const span = 1 - Math.abs(2 * lightness - 1)
  const scale = span === 0 ? 0 : (1 - Math.abs(2 * target - 1)) / span
  return '#' + channels.map(c => Math.round(Math.max(0, Math.min(1, target + (c - lightness) * scale)) * 255)
    .toString(16).padStart(2, '0')).join('').toUpperCase()
}

/** WCAG relative luminance of a resolved six-digit color, 0 to 1. */
export function relativeLuminance(color: string): number {
  const [red, green, blue] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255)
    .map(channel => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4)
  return .2126 * red + .7152 * green + .0722 * blue
}

/** WCAG contrast ratio of two resolved six-digit colors, 1 to 21. */
export function contrastRatio(first: string, second: string): number {
  const [low, high] = [relativeLuminance(first), relativeLuminance(second)].sort((a, b) => a - b)
  return (high + .05) / (low + .05)
}
