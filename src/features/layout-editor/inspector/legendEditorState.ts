import type { KeyLegend, LegendPosition } from '../../../core/model/layout'
import { LEGEND_POSITIONS } from '../../../core/model/layout'
import { resolveLegendColor } from '../../../core/rendering/color'
import { resolveLegendSize } from '../../../core/rendering/legendLayout'

export const LEGEND_POSITION_LABELS: Readonly<Record<LegendPosition, string>> = {
  'top-left': 'Top left', 'top-center': 'Top center', 'top-right': 'Top right',
  'center-left': 'Center left', center: 'Center', 'center-right': 'Center right',
  'bottom-left': 'Bottom left', 'bottom-center': 'Bottom center', 'bottom-right': 'Bottom right',
  'front-left': 'Front left', 'front-center': 'Front center', 'front-right': 'Front right',
}

export const TOP_LEGEND_POSITIONS = LEGEND_POSITIONS.slice(0, 9)
export const FRONT_LEGEND_POSITIONS = LEGEND_POSITIONS.slice(9)
export const LEGEND_SIZE_CHOICES = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const
export const INITIAL_LEGEND_POSITION: LegendPosition = 'center'

export function legendTextareaKeyIntent(key: string, ctrlKey: boolean, metaKey: boolean) {
  if (key === 'Escape') return 'discard' as const
  if (key === 'Enter' && (ctrlKey || metaKey)) return 'commit' as const
  return 'none' as const
}

export function hasLegendPositionData(legend: KeyLegend, position: LegendPosition): boolean {
  return legend.text[position] !== undefined || legend.colors[position] !== undefined
    || legend.sizes[position] !== undefined || legend.kleHtml?.[position] !== undefined
}

export function effectiveLegendValues(legend: KeyLegend, position: LegendPosition) {
  return { color: resolveLegendColor(legend, position).value, size: resolveLegendSize(legend, position) }
}

export function isStandardLegendSize(size: number | undefined): size is typeof LEGEND_SIZE_CHOICES[number] {
  return size !== undefined && Number.isInteger(size) && size >= 1 && size <= 9
}
