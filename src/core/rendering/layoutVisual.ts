import type { KeyboardLayout } from '../model/layout'
import { resolveRenderColor } from './color'
import { computeGroupVisuals } from './groupVisual'
import { computeKeyVisual } from './keyVisual'
import { DEFAULT_RENDER_TOKENS } from './tokens'
import type { LayoutRenderOptions, LayoutVisualModel } from './types'

export function computeLayoutVisual(layout: KeyboardLayout, options: LayoutRenderOptions = {}): LayoutVisualModel {
  const tokens = options.tokens ?? DEFAULT_RENDER_TOKENS
  const groups = computeGroupVisuals(layout, tokens, options)
  const themes = new Map(groups.map(group => [group.groupId, group.keyTheme]))
  return { keys: layout.keys.map(key => computeKeyVisual(key, tokens,
    key.groupId === undefined ? undefined : themes.get(key.groupId))),
    groups,
    background: resolveRenderColor(layout.appearance.backgroundColor, tokens.colors.background),
    showBackground: options.showBackground ?? true }
}
