import type { TFunction } from 'i18next'
import type { LegendFontPresetId } from '../../shared/legend-fonts/registry'

export const LEGEND_FONT_DISPLAY_NAME_KEYS = {
  neutral: 'settings.legendFont.fontNames.neutral',
  modern: 'settings.legendFont.fontNames.modern',
  kawaii: 'settings.legendFont.fontNames.kawaii',
  gothic: 'settings.legendFont.fontNames.gothic',
  starlight: 'settings.legendFont.fontNames.starlight',
  pixel: 'settings.legendFont.fontNames.pixel',
  'neo-retro': 'settings.legendFont.fontNames.neoRetro',
  electric: 'settings.legendFont.fontNames.electric',
} as const satisfies Record<LegendFontPresetId, string>

/** UI-only name. Rendering, font loading and export continue to use registry values. */
export function legendFontDisplayName(id: LegendFontPresetId, t: TFunction): string {
  return t(LEGEND_FONT_DISPLAY_NAME_KEYS[id])
}
