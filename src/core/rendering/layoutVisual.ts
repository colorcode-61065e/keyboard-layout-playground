import type { KeyboardLayout } from '../model/layout'
import { resolveRenderColor } from './color'
import { computeGroupVisuals } from './groupVisual'
import { computeKeyVisual } from './keyVisual'
import { computePartVisuals } from './partVisual'
import { DEFAULT_RENDER_TOKENS } from './tokens'
import type { LayoutRenderOptions, LayoutVisualModel } from './types'

export function computeLayoutVisual(layout: KeyboardLayout, options: LayoutRenderOptions = {}): LayoutVisualModel {
  const tokens = options.tokens ?? DEFAULT_RENDER_TOKENS
  const textTokens = options.legendFont ? { ...tokens, legend: { ...tokens.legend, ...options.legendFont } } : tokens
  const groups = computeGroupVisuals(layout, textTokens, options)
  const themes = new Map(groups.map(group => [group.groupId, group.keyTheme]))
  const background = resolveRenderColor(layout.appearance.backgroundColor, tokens.colors.background)
  const behind = (groupId: string | undefined) => (groupId === undefined ? undefined : themes.get(groupId)?.surfaceColor.value)
    ?? (options.showBackground === false ? '#FFFFFF' : background.value)
  return { keys: layout.keys.map(key => {
    const visual = computeKeyVisual(key, textTokens,
      key.groupId === undefined ? undefined : themes.get(key.groupId))
    return options.showLegends === false ? { ...visual, legends: [] } : visual
  }),
    parts: layout.parts.filter(part => part.kind !== 'board' || options.showBoards !== false)
      .flatMap(part => computePartVisuals(part, options.partStyle ?? 'drawn', behind(part.groupId))),
    groups, background,
    showBackground: options.showBackground ?? true }
}
