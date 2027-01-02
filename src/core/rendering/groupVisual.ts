import { computeSelectionBounds } from '../geometry/selection'
import { layoutItems } from '../model/items'
import type { KeyboardLayout } from '../model/layout'
import { mixColor, resolveRenderColor } from './color'
import { resolveGroupTextColor } from './groupTextColor'
import { estimateTextWidthEm } from './textWidth'
import type { GroupVisual, LayoutRenderOptions, RenderTokens } from './types'

type GroupRenderOptions = Pick<LayoutRenderOptions, 'showGroups' | 'groupOpacity'>

/** As large as the name fits between the insets, by its estimated width. A name too long even for the smallest size sticks out. */
function labelFontSize(name: string, width: number, { group, legend }: RenderTokens): number {
  const fitting = (width - group.labelInsetX * 2) / estimateTextWidthEm(name, legend.widths)
  return Math.max(group.labelMinFontSize, Math.min(group.labelFontSize, fitting))
}

/** Computes visual-only Group decoration from current Formal World Geometry. */
export function computeGroupVisuals(layout: KeyboardLayout, tokens: RenderTokens,
  options: GroupRenderOptions = {}): GroupVisual[] {
  const spec = tokens.group
  if (!(options.showGroups ?? layout.editor.showGroups)) return []
  const surfaceMix = options.groupOpacity ?? layout.editor.groupOpacity
  return layout.groups.flatMap(group => {
    const members = layoutItems(layout).filter(item => item.groupId === group.id)
    const formalBounds = computeSelectionBounds(members)
    if (formalBounds === undefined) return []
    const effectiveColor = resolveRenderColor(group.color, tokens.colors.group)
    const color = effectiveColor.value
    const usedFallback = effectiveColor.usedFallback
    const textColor = resolveGroupTextColor(group.color, tokens.colors.group)
    const surfaceColor = mixColor('#FFFFFF', color, surfaceMix)
    const stoneColor = mixColor(surfaceColor, color, .30)
    const x = formalBounds.minX - spec.paddingX
    const y = formalBounds.minY - spec.paddingTop
    const bounds = { x, y,
      width: formalBounds.maxX - formalBounds.minX + spec.paddingX * 2,
      height: formalBounds.maxY - formalBounds.minY + spec.paddingTop + spec.paddingBottom,
      radius: spec.cornerRadius }
    const fontSize = labelFontSize(group.name, bounds.width, tokens)
    return [{ groupId: group.id, bounds,
      fill: surfaceColor,
      stroke: color, strokeWidth: spec.strokeWidth, strokeOpacity: spec.strokeOpacity,
      keyTheme: {
        surfaceColor: { value: surfaceColor, usedFallback },
        textColor,
        jewel: {
          baseColor: { value: surfaceColor, usedFallback },
          stoneColor: { value: stoneColor, usedFallback },
          rimColor: mixColor(surfaceColor, color, .45),
          glossColor: mixColor(stoneColor, '#FFFFFF', tokens.jewel.gloss.strength),
          specularColor: mixColor(stoneColor, '#FFFFFF', tokens.jewel.specular.strength),
        },
      },
      ...(group.name === '' ? {} : { label: { text: group.name,
        x: x + spec.labelInsetX,
        // A smaller name stays in the middle of the band. The correction of the preset is that of its legends.
        y: y + spec.labelInsetY + (spec.labelFontSize - fontSize) / 2 + fontSize * (tokens.legend.verticalOffsetEm ?? 0),
        fontSize, fontMetrics: { ascentEm: tokens.legend.ascentEm, descentEm: tokens.legend.descentEm },
        color: textColor.value,
        fontFamily: tokens.legend.fontFamily, fontWeight: tokens.legend.fontWeight,
        fontStyle: tokens.legend.fontStyle, textAnchor: 'start' as const } }) }]
  })
}
