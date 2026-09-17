import type { KeyboardLayout } from '../../../core/model/layout'
import { resolveLegendFontPreset } from '../../../shared/legend-fonts/registry'
import type { LegendFontPreferenceControl } from '../../../shared/legend-fonts/registry'
import { formatInspectorNumber, formatMeasurement } from '../inspector/measurement'

export const SETTINGS_SECTIONS = [
  { id: 'grid-units', label: 'Grid & Units' }, { id: 'snap', label: 'Snap' },
  { id: 'display', label: 'Display' }, { id: 'legend-font', label: 'Legend Font' },
] as const
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number]['id']
export type SettingsView = 'root' | SettingsSection

export function settingsSummary(layout: KeyboardLayout, section: SettingsSection, preference?: LegendFontPreferenceControl): string {
  const editor = layout.editor
  if (section === 'grid-units') return formatMeasurement(editor.gridSpacing.x, editor.measurementUnit) + ' × '
    + formatMeasurement(editor.gridSpacing.y, editor.measurementUnit) + ' ' + editor.measurementUnit
  if (section === 'snap') return { grid: 'Grid', 'relative-grid': 'Relative grid', free: 'Free' }[editor.snapMode]
  if (section === 'display') return 'Grid ' + (editor.showGrid ? 'on' : 'off') + ' · Groups '
    + (editor.showGroups ? 'on' : 'off') + ' · ' + formatInspectorNumber(editor.groupOpacity * 100) + '%'
  if (!preference) return 'Legacy font · this Showcase'
  const font = resolveLegendFontPreset(preference.presetId)
  return font.label + ' · ' + font.fontName
}
