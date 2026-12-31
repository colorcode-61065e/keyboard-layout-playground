import type { Bounds } from '../geometry/rect'
import { LEGEND_POSITIONS } from '../model/layout'
import type { KeyLegend, LegendPosition } from '../model/layout'
import { resolveLegendColor } from './color'
import { DEFAULT_RENDER_TOKENS } from './tokens'
import type { LegendLayout, RenderTokens, ResolvedColor } from './types'

export function legendSizeToU(size: number): number { return (3 + size) / 27 }
const validSize = (size: number | undefined): size is number => Number.isInteger(size) && size! >= 1 && size! <= 9
export function resolveLegendSize(legend: KeyLegend, position: LegendPosition): number {
  return validSize(legend.sizes[position]) ? legend.sizes[position]! : validSize(legend.defaultSize) ? legend.defaultSize : 3
}
export function computeLegendLayout(legend: KeyLegend, primaryTop: Bounds, primaryOuter: Bounds,
  tokens: RenderTokens = DEFAULT_RENDER_TOKENS, frontTop: Bounds = primaryTop,
  visualColor?: ResolvedColor): LegendLayout[] {
  const pad = tokens.legend.padding
  const frontHorizontalPad = tokens.legend.frontHorizontalPadding
  const left = primaryTop.minX + pad, right = primaryTop.maxX - pad
  const top = primaryTop.minY + pad, bottom = primaryTop.maxY - pad
  return LEGEND_POSITIONS.flatMap((position, index) => {
    const text = legend.text[position]
    if (text === undefined || text === '') return []
    const lines = text.split('\n')
    const requestedFontSize = legendSizeToU(resolveLegendSize(legend, position))
    const frontBandHeight = Math.max(0, primaryOuter.maxY - frontTop.maxY)
    const availableFrontHeight = Math.max(0, frontBandHeight - 2 * tokens.legend.frontPadding)
    const maxFrontFontSize = availableFrontHeight / (lines.length * tokens.legend.lineHeight)
    const fontSize = index >= 9 ? Math.min(requestedFontSize, maxFrontFontSize) : requestedFontSize
    const lineHeight = fontSize * tokens.legend.lineHeight
    const blockHeight = lines.length * lineHeight
    const column = index % 3
    const x = index >= 9
      ? [frontTop.minX + frontHorizontalPad,
          ((frontTop.minX + frontHorizontalPad) + (frontTop.maxX - frontHorizontalPad)) / 2,
          frontTop.maxX - frontHorizontalPad][column]
      : [left, (left + right) / 2, right][column]
    const anchorTop = index < 3 ? top : index < 6 ? (top + bottom - blockHeight) / 2
      : index < 9 ? bottom - blockHeight : (frontTop.maxY + primaryOuter.maxY - blockHeight) / 2
    // Shift the entire block before Key rotation; retain line spacing and slot semantics.
    const blockTop = anchorTop + fontSize * (tokens.legend.verticalOffsetEm ?? 0)
    return [{ position, x, blockTop, blockHeight, fontSize, textAnchor: (['start', 'middle', 'end'] as const)[column],
      color: visualColor ?? resolveLegendColor(legend, position, tokens.colors.legend),
      lines: lines.map((text, i) => ({ text, centerY: blockTop + (i + .5) * lineHeight })),
      fontMetrics: { ascentEm: tokens.legend.ascentEm, descentEm: tokens.legend.descentEm },
      fontFamily: tokens.legend.fontFamily, fontWeight: tokens.legend.fontWeight, fontStyle: tokens.legend.fontStyle }]
  })
}
