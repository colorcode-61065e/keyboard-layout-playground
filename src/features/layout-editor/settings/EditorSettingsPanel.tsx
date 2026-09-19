import { useState } from 'react'
import { SETTINGS_SECTIONS, settingsSummary } from './settingsNavigation'
import type { SettingsView } from './settingsNavigation'
import type { DocumentOperation, DocumentTransactionStatus } from '../../../core/editor/documentTransaction'
import type { KeyboardLayout } from '../../../core/model/layout'
import { LEGEND_FONT_PRESETS } from '../../../shared/legend-fonts/registry'
import type { LegendFontPreferenceControl } from '../../../shared/legend-fonts/registry'
import { NumericField, NumberField } from '../inspector/DraftFields'
import { setEditorSetting, setGridSpacing } from './editorSettingsOperations'
import './settings.css'
import { useTranslation } from 'react-i18next'

export interface EditorSettingsPanelProps {
  layout: KeyboardLayout
  disabled: boolean
  commit: (operation: DocumentOperation) => DocumentTransactionStatus
  fontPreference?: LegendFontPreferenceControl
}

export function EditorSettingsPanel(props: EditorSettingsPanelProps) {
  const [view, navigate] = useState<SettingsView>('root')
  return <EditorSettingsContent {...props} view={view} navigate={navigate} />
}
export function EditorSettingsContent({ layout, disabled, commit, fontPreference, view, navigate }:
  EditorSettingsPanelProps & { view: SettingsView; navigate: (view: SettingsView) => void }) {
  const { t } = useTranslation()
  const settings = layout.editor
  if (view === 'root') return <section className="settings-root"><h3>{t('settings.title')}</h3>
    <div className="selection-overview-rows">{SETTINGS_SECTIONS.map(item =>
      <button type="button" key={item.id} className="selection-overview-row" data-inspector-navigation
        aria-label={t('settings.open', { section: t(item.labelKey) })} onClick={() => navigate(item.id)}>
        <strong>{t(item.labelKey)}</strong><span className="selection-row-summary">{settingsSummary(layout, item.id, fontPreference, t)}</span>
        <span className="settings-row-arrow" aria-hidden="true">›</span>
      </button>)}</div></section>
  return <div className="settings-panel">
    <div className="inspector-detail-heading"><button type="button" data-inspector-navigation
      aria-label={t('common.backTo', { target: t('settings.title') })} onClick={() => navigate('root')}>‹ {t('settings.back')}</button></div>
    {view === 'grid-units' && <section><h3>{t('settings.sections.gridUnits')}</h3>
      <label className="inspector-field"><span>{t('settings.gridUnits.measurementUnit')}</span>
        <select value={settings.measurementUnit} disabled={disabled}
          onChange={event => commit(setEditorSetting('measurementUnit', event.target.value as 'u' | 'mm'))}>
          <option value="u">{t('settings.gridUnits.unitU')}</option><option value="mm">{t('settings.gridUnits.unitMm')}</option>
        </select></label>
      <div className="inspector-field-grid">{(['x', 'y'] as const).map(axis =>
        <NumericField key={axis + ':' + settings.measurementUnit} label={t(axis === 'x' ? 'settings.gridUnits.spacingX' : 'settings.gridUnits.spacingY')}
          valueU={settings.gridSpacing[axis]} unit={settings.measurementUnit} minU={.05} disabled={disabled}
          onCommit={value => commit(setGridSpacing(axis, value))} />)}</div>
      <p className="settings-help">{t('settings.gridUnits.help')}</p>
    </section>}
    {view === 'snap' && <section><h3>{t('settings.sections.snap')}</h3><label className="inspector-field"><span>{t('settings.snap.mode')}</span>
      <select value={settings.snapMode} disabled={disabled}
        onChange={event => commit(setEditorSetting('snapMode', event.target.value as typeof settings.snapMode))}>
        <option value="grid">{t('settings.snap.grid')}</option>
        <option value="relative-grid">{t('settings.snap.relativeGrid')}</option>
        <option value="free">{t('settings.snap.free')}</option>
      </select></label><p className="settings-help">{t('settings.snap.help')}</p></section>}
    {view === 'display' && <section><h3>{t('settings.sections.display')}</h3>
      <label className="settings-checkbox"><input type="checkbox" checked={settings.showGrid} disabled={disabled}
        onChange={event => commit(setEditorSetting('showGrid', event.target.checked))} />{t('settings.display.showGrid')}</label>
      <label className="settings-checkbox"><input type="checkbox" checked={settings.showGroups} disabled={disabled}
        onChange={event => commit(setEditorSetting('showGroups', event.target.checked))} />{t('settings.display.showGroups')}</label>
      <NumberField label={t('settings.display.groupOpacity')} value={settings.groupOpacity} disabled={disabled}
        onCommit={value => commit(setEditorSetting('groupOpacity', value))} />
      <p className="settings-help">{t('settings.display.help')}</p>
    </section>}
    {view === 'legend-font' && <section><h3>{t('settings.sections.legendFont')}</h3>
      <p className="settings-help">{t('settings.legendFont.help')}</p>
      {fontPreference ? <fieldset className="legend-font-picker"><legend className="visually-hidden">{t('settings.legendFont.preset')}</legend>
        {LEGEND_FONT_PRESETS.map(font => <label key={font.id} className="legend-font-choice">
          <input type="radio" name="legend-font-preset" value={font.id} checked={fontPreference.presetId === font.id}
            onChange={() => fontPreference.onChange(font.id)} />
          <span><strong>{font.label}</strong><small>{font.fontName}</small></span>
          {fontPreference.presetId === font.id && <span className="font-choice-check" aria-hidden="true">✓</span>}
        </label>)}
      </fieldset> : <p className="settings-help"><a href="/?editor">{t('settings.legendFont.openEditor')}</a> · {t('settings.legendFont.unavailable')}</p>}
    </section>}
  </div>
}
