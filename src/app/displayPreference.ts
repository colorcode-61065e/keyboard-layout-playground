import { DEFAULT_LEGEND_FONT_PRESET, resolveLegendFontPreset } from '../shared/legend-fonts/registry'
import type { LegendFontPresetId } from '../shared/legend-fonts/registry'

export const LEGEND_FONT_STORAGE_KEY = 'indivijewel.display.legendFontPreset'
type PreferenceStorage = Pick<Storage, 'getItem' | 'setItem'>
export type StorageAccess = () => PreferenceStorage
const browserStorage: StorageAccess = () => window.localStorage

export function readLegendFontPreference(storage: StorageAccess = browserStorage): LegendFontPresetId {
  try { return resolveLegendFontPreset(storage().getItem(LEGEND_FONT_STORAGE_KEY)).id }
  catch { return DEFAULT_LEGEND_FONT_PRESET }
}
export function writeLegendFontPreference(id: LegendFontPresetId, storage: StorageAccess = browserStorage): boolean {
  try { storage().setItem(LEGEND_FONT_STORAGE_KEY, id); return true }
  catch { return false }
}
