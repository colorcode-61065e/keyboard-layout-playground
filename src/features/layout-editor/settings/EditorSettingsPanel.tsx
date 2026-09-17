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
  const settings = layout.editor
  if (view === 'root') return <section className="settings-root"><h3>Settings</h3>
    <div className="selection-overview-rows">{SETTINGS_SECTIONS.map(item =>
      <button type="button" key={item.id} className="selection-overview-row" data-inspector-navigation
        aria-label={'Open Settings ' + item.label} onClick={() => navigate(item.id)}>
        <strong>{item.label}</strong><span className="selection-row-summary">{settingsSummary(layout, item.id, fontPreference)}</span>
        <span className="settings-row-arrow" aria-hidden="true">›</span>
      </button>)}</div></section>
  return <div className="settings-panel">
    <div className="inspector-detail-heading"><button type="button" data-inspector-navigation
      aria-label="Back to Settings" onClick={() => navigate('root')}>‹ Settings</button></div>
    {view === 'grid-units' && <section><h3>Grid &amp; Units</h3>
      <label className="inspector-field"><span>Measurement unit</span>
        <select value={settings.measurementUnit} disabled={disabled}
          onChange={event => commit(setEditorSetting('measurementUnit', event.target.value as 'u' | 'mm'))}>
          <option value="u">u — key units</option><option value="mm">mm — millimeters</option>
        </select></label>
      <div className="inspector-field-grid">{(['x', 'y'] as const).map(axis =>
        <NumericField key={axis + ':' + settings.measurementUnit} label={'Grid spacing ' + axis.toUpperCase()}
          valueU={settings.gridSpacing[axis]} unit={settings.measurementUnit} minU={.05} disabled={disabled}
          onCommit={value => commit(setGridSpacing(axis, value))} />)}</div>
      <p className="settings-help">1u = 19.05mm. Changing units keeps the layout and grid spacing unchanged.</p>
    </section>}
    {view === 'snap' && <section><h3>Snap</h3><label className="inspector-field"><span>Snap mode</span>
      <select value={settings.snapMode} disabled={disabled}
        onChange={event => commit(setEditorSetting('snapMode', event.target.value as typeof settings.snapMode))}>
        <option value="grid">Grid — align to grid</option>
        <option value="relative-grid">Relative grid — keep offset</option>
        <option value="free">Free — no snapping</option>
      </select></label></section>}
    {view === 'display' && <section><h3>Display</h3>
      <label className="settings-checkbox"><input type="checkbox" checked={settings.showGrid} disabled={disabled}
        onChange={event => commit(setEditorSetting('showGrid', event.target.checked))} />Show grid</label>
      <label className="settings-checkbox"><input type="checkbox" checked={settings.showGroups} disabled={disabled}
        onChange={event => commit(setEditorSetting('showGroups', event.target.checked))} />Show groups</label>
      <NumberField label="Group opacity" value={settings.groupOpacity} disabled={disabled}
        onCommit={value => commit(setEditorSetting('groupOpacity', value))} />
      <p className="settings-help">0–1 · Group color mixed with white. Enter or leave the field to apply.</p>
    </section>}
    {view === 'legend-font' && <section><h3>Legend Font</h3>
      <p className="settings-help">Saved on this device. Applies to key legends; separate from layout undo and redo.</p>
      {fontPreference ? <fieldset className="legend-font-picker"><legend className="visually-hidden">Legend font preset</legend>
        {LEGEND_FONT_PRESETS.map(font => <label key={font.id} className="legend-font-choice">
          <input type="radio" name="legend-font-preset" value={font.id} checked={fontPreference.presetId === font.id}
            onChange={() => fontPreference.onChange(font.id)} />
          <span><strong>{font.label}</strong><small>{font.fontName}</small></span>
          {fontPreference.presetId === font.id && <span className="font-choice-check" aria-hidden="true">✓</span>}
        </label>)}
      </fieldset> : <p className="settings-help"><a href="/?editor">Open Layout Editor</a> to choose a display font. This earlier Showcase uses the legacy font.</p>}
    </section>}
  </div>
}
