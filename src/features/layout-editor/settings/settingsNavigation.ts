import type { KeyboardLayout } from '../../../core/model/layout'
import { resolveLegendFontPreset } from '../../../shared/legend-fonts/registry'
import type { LegendFontPreferenceControl } from '../../../shared/legend-fonts/registry'
import { formatInspectorNumber, formatMeasurement } from '../inspector/measurement'
import type { TFunction } from 'i18next'
import { appI18n } from '../../../shared/i18n/i18n'
import { legendFontDisplayName } from '../../../shared/i18n/legendFontDisplayName'

export const SETTINGS_SECTIONS = [
  { id: 'layout-info', labelKey: 'settings.sections.layoutInfo' },
  { id: 'grid-units', labelKey: 'settings.sections.gridUnits' },
  { id: 'snap', labelKey: 'settings.sections.snap' },
  { id: 'display', labelKey: 'settings.sections.display' },
  { id: 'legend-font', labelKey: 'settings.sections.legendFont' },
] as const
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number]['id']
export type SettingsView = 'root' | SettingsSection

export function settingsSummary(layout: KeyboardLayout, section: SettingsSection, preference?: LegendFontPreferenceControl,
  t: TFunction = appI18n.t): string {
  const editor = layout.editor
  if (section === 'layout-info') return t('settings.layoutInfo.summary', {
    name: layout.metadata.name === '' ? t('settings.layoutInfo.unset') : layout.metadata.name,
    author: layout.metadata.author === undefined || layout.metadata.author === ''
      ? t('settings.layoutInfo.unset') : layout.metadata.author,
  })
  if (section === 'grid-units') return formatMeasurement(editor.gridSpacing.x, editor.measurementUnit) + ' × '
    + formatMeasurement(editor.gridSpacing.y, editor.measurementUnit) + ' ' + editor.measurementUnit
  if (section === 'snap') return t({ grid: 'settings.snap.value.grid', 'relative-grid': 'settings.snap.value.relativeGrid', free: 'settings.snap.value.free' }[editor.snapMode])
  if (section === 'display') {
    const visibility = {
      grid: t(editor.showGrid ? 'settings.display.shown' : 'settings.display.hidden'),
      groups: t(editor.showGroups ? 'settings.display.shown' : 'settings.display.hidden'),
    }
    return editor.showGroups
      ? t('settings.display.summaryWithStrength', {
        ...visibility,
        strength: formatInspectorNumber(editor.groupOpacity * 100),
      })
      : t('settings.display.summaryWithoutStrength', visibility)
  }
  if (!preference) return t('settings.legendFont.legacySummary')
  const font = resolveLegendFontPreset(preference.presetId)
  return t('settings.legendFont.summary', { preset: font.label, font: legendFontDisplayName(font.id, t) })
}
