import type { KeyboardLayout } from '../model/layout'
import { resolveRenderColor } from './color'
import { computeKeyVisual } from './keyVisual'
import { DEFAULT_RENDER_TOKENS } from './tokens'
import type { LayoutRenderOptions, LayoutVisualModel } from './types'

export function computeLayoutVisual(layout: KeyboardLayout, options: LayoutRenderOptions = {}): LayoutVisualModel {
  const tokens = options.tokens ?? DEFAULT_RENDER_TOKENS
  return { keys: layout.keys.map(key => computeKeyVisual(key, tokens)),
    background: resolveRenderColor(layout.appearance.backgroundColor, tokens.colors.background),
    showBackground: options.showBackground ?? true }
}
