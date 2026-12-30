import { contrastRatio, mixColor } from './color'
import { DEFAULT_RENDER_TOKENS } from './tokens'
import type { KeyVisualModel } from './types'

/** Kept apart from the shape of the case, which is loaded only once a case is drawn. */
export const CASE_COLOR_TOKENS = Object.freeze({
  /** How far the colour of the keys is mixed with black; the later ones where it would melt into the background. */
  darken: [.18, .24, .3, .36] as const,
  /** How far it is mixed with white instead, on a background as dark as itself. */
  lighten: [.12, .18, .24, .32] as const,
  /** The least contrast between the case and the background (WCAG ratio). */
  minimumContrast: 1.3,
})

/** The colour most keys are drawn in, of the first key on a tie. A JEWEL key counts with its base. */
export function mostCommonKeyColor(keys: readonly KeyVisualModel[]): string {
  const counts = new Map<string, number>()
  for (const { body } of keys) {
    const color = (body.kind === 'jewel' ? body.baseColor : body.topColor).value.toUpperCase()
    counts.set(color, (counts.get(color) ?? 0) + 1)
  }
  let best: string = DEFAULT_RENDER_TOKENS.colors.standard, most = 0
  for (const [color, count] of counts) if (count > most) { best = color; most = count }
  return best
}

/** A little darker than the keys. Where that looks like the background: darker still, or lighter on a dark one. */
export function automaticCaseColor(keys: readonly KeyVisualModel[], background?: string): string {
  const key = mostCommonKeyColor(keys)
  const { darken, lighten } = CASE_COLOR_TOKENS
  return colorThatStandsOut([...darken.map(amount => mixColor(key, '#000000', amount)), ...lighten.map(amount => mixColor(key, '#FFFFFF', amount))], background)
}

/** The first colour that does not melt into the background, else the one that does so least. */
export function colorThatStandsOut(candidates: readonly string[], background?: string): string {
  if (background === undefined) return candidates[0]
  const { minimumContrast } = CASE_COLOR_TOKENS
  return candidates.find(color => contrastRatio(color, background) >= minimumContrast)
    ?? candidates.reduce((best, color) => contrastRatio(color, background) > contrastRatio(best, background) ? color : best)
}
