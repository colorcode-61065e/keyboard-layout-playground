import { useState } from 'react'
import { SETTINGS_SECTIONS, settingsSummary } from './settingsNavigation'
import type { SettingsSection } from './settingsNavigation'
import { InspectorAccordion } from '../inspector/InspectorAccordion'
import type { DocumentOperation, DocumentTransactionStatus } from '../../../core/editor/documentTransaction'
import type { KeyboardLayout } from '../../../core/model/layout'
import { LEGEND_FONT_PRESETS } from '../../../shared/legend-fonts/registry'
import type { LegendFontPreferenceControl } from '../../../shared/legend-fonts/registry'
import { NumericField } from '../inspector/DraftFields'
import { setEditorSetting, setGridSpacing, setLayoutBackgroundColor, setLayoutMetadata } from './editorSettingsOperations'
import { ColorField } from '../inspector/ColorField'
import { isCanonicalColor } from '../../../core/validation/layout'
import './settings.css'
import { useTranslation } from 'react-i18next'
import { MetadataField } from './MetadataField'
import { ChoiceGroup } from '../../../shared/ui/ChoiceGroup'
import { Slider } from '../../../shared/ui/Slider'
import { legendFontDisplayName } from '../../../shared/i18n/legendFontDisplayName'

export interface EditorSettingsPanelProps {
  layout: KeyboardLayout
  disabled: boolean
  commit: (operation: DocumentOperation) => DocumentTransactionStatus
  /** Shows a setting being dragged (the group opacity) on the canvas; `undefined` stops it. */
  preview?: (operation: DocumentOperation | undefined) => void
  fontPreference?: LegendFontPreferenceControl
}

/**
 * The group opacity as a 0–100% slider in 1% steps, its value beside the label. It is stored as 0–1, as
 * before; a stored value between the percent steps is shown as it is until moved.
 */
function GroupOpacityField({ opacity, disabled, commit, preview }: {
  opacity: number; disabled: boolean
  commit: (percent: number) => DocumentTransactionStatus
  preview: (percent: number | undefined) => void
}) {
  const { t } = useTranslation()
  const percent = opacity * 100
  const shown = `${Number(percent.toFixed(2))}%`
  return <div className="inspector-field legend-size-field">
    <div className="inspector-slider-heading"><span>{t('settings.display.groupOpacity')}</span>
      <output className="inspector-slider-value" aria-hidden="true">{shown}</output></div>
    <Slider label={t('settings.display.groupOpacity')} min={0} max={100} step={1} value={percent} disabled={disabled}
      valueText={value => value === undefined || value === percent ? shown : `${value}%`}
      onInput={value => preview(value)} onCancel={() => preview(undefined)} onCommit={value => commit(value)} />
    <div className="inspector-slider-scale" aria-hidden="true"><span>0%</span><span>100%</span></div>
  </div>
}

/** The settings sections, opening in place one at a time; the caller may hold which one is open. */
export function EditorSettingsPanel({ open: controlledOpen, onOpenChange, ...props }: EditorSettingsPanelProps & {
  open?: SettingsSection; onOpenChange?: (open: SettingsSection | undefined) => void
}) {
  const [ownOpen, setOwnOpen] = useState<SettingsSection | undefined>(undefined)
  const controlled = onOpenChange !== undefined
  return <EditorSettingsContent {...props} open={controlled ? controlledOpen : ownOpen} onOpenChange={controlled ? onOpenChange : setOwnOpen} />
}
export function EditorSettingsContent({ layout, disabled, commit, preview = () => {}, fontPreference, open, onOpenChange }:
  EditorSettingsPanelProps & { open: SettingsSection | undefined; onOpenChange: (open: SettingsSection | undefined) => void }) {
  const { t } = useTranslation()
  const settings = layout.editor
  const summary = (id: SettingsSection) => id === 'display'
    ? <span className="settings-display-summary">
      <span><span className="settings-background-swatch" data-invalid={!isCanonicalColor(layout.appearance.backgroundColor) || undefined}
        style={isCanonicalColor(layout.appearance.backgroundColor)
          ? { backgroundColor: layout.appearance.backgroundColor } : undefined} aria-hidden="true" />
        {t('settings.display.backgroundSummary', { color: layout.appearance.backgroundColor })}</span>
      <span>{settingsSummary(layout, id, fontPreference, t)}</span>
    </span>
    : id === 'layout-info' ? <span className="settings-layout-info-summary">
      <span>{t('settings.layoutInfo.nameSummary', { value: layout.metadata.name || t('settings.layoutInfo.unset') })}</span>
      <span>{t('settings.layoutInfo.authorSummary', { value: layout.metadata.author || t('settings.layoutInfo.unset') })}</span>
    </span> : settingsSummary(layout, id, fontPreference, t)
  const content = (view: SettingsSection) => <div className="settings-panel">
    {view === 'layout-info' && <section className="settings-section"><h3>{t('settings.sections.layoutInfo')}</h3>
      <MetadataField label={t('settings.layoutInfo.name')} value={layout.metadata.name} disabled={disabled}
        commit={value => commit(setLayoutMetadata('name', value))} />
      <MetadataField label={t('settings.layoutInfo.author')} value={layout.metadata.author ?? ''} disabled={disabled}
        commit={value => commit(setLayoutMetadata('author', value))} />
      <p className="settings-help">{t('settings.layoutInfo.help')}</p>
    </section>}
    {view === 'grid-units' && <section className="settings-section"><h3>{t('settings.sections.gridUnits')}</h3>
      <ChoiceGroup variant="segment" label={t('settings.gridUnits.measurementUnit')} value={settings.measurementUnit} disabled={disabled}
        options={[{ value: 'u', label: 'u', ariaLabel: t('settings.gridUnits.unitU') }, { value: 'mm', label: 'mm', ariaLabel: t('settings.gridUnits.unitMm') }]}
        onChange={value => commit(setEditorSetting('measurementUnit', value))} />
      <div className="inspector-field-grid">{(['x', 'y'] as const).map(axis =>
        <NumericField key={axis + ':' + settings.measurementUnit} label={t(axis === 'x' ? 'settings.gridUnits.spacingX' : 'settings.gridUnits.spacingY')}
          valueU={settings.gridSpacing[axis]} unit={settings.measurementUnit} minU={.05} disabled={disabled}
          onCommit={value => commit(setGridSpacing(axis, value))} />)}</div>
      <p className="settings-help">{t('settings.gridUnits.help')}</p>
    </section>}
    {view === 'snap' && <section className="settings-section"><h3>{t('settings.sections.snap')}</h3>
      {/* Each mode is a card with its description. The group's name repeats the heading right above, so it is
          kept for screen readers only. */}
      <ChoiceGroup variant="cards" hideLabel label={t('settings.snap.mode')} value={settings.snapMode} disabled={disabled}
        options={([['grid', 'grid'], ['relative-grid', 'relativeGrid'], ['free', 'free']] as const).map(([value, key]) => ({
          value, label: t(`settings.snap.value.${key}`), description: t(`settings.snap.description.${key}`) }))}
        onChange={value => commit(setEditorSetting('snapMode', value))} />
      <p className="settings-snap-note">{t('settings.snap.positionOnlyHelp')}</p></section>}
    {view === 'display' && <section className="settings-section"><h3>{t('settings.sections.display')}</h3>
      <ColorField label={t('settings.display.backgroundColor')} value={layout.appearance.backgroundColor}
        disabled={disabled} commit={value => commit(setLayoutBackgroundColor(value))}
        ariaLabel={t('settings.display.backgroundColor')} />
      <label className="settings-checkbox"><input type="checkbox" checked={settings.showGrid} disabled={disabled}
        onChange={event => commit(setEditorSetting('showGrid', event.target.checked))} />{t('settings.display.showGrid')}</label>
      <label className="settings-checkbox"><input type="checkbox" checked={settings.showGroups} disabled={disabled}
        onChange={event => commit(setEditorSetting('showGroups', event.target.checked))} />{t('settings.display.showGroups')}</label>
      <GroupOpacityField opacity={settings.groupOpacity} disabled={disabled}
        commit={percent => commit(setEditorSetting('groupOpacity', percent / 100))}
        preview={percent => preview(percent === undefined ? undefined : setEditorSetting('groupOpacity', percent / 100))} />
      <p className="settings-help">{t('settings.display.help')}</p>
    </section>}
    {view === 'legend-font' && <section className="settings-section"><h3>{t('settings.sections.legendFont')}</h3>
      <p className="settings-help">{t('settings.legendFont.help')}</p>
      {fontPreference ? <fieldset className="legend-font-picker"><legend className="visually-hidden">{t('settings.legendFont.preset')}</legend>
        {LEGEND_FONT_PRESETS.map(font => <label key={font.id} className="legend-font-choice" data-unavailable={!font.isAvailable || undefined}>
          <input type="radio" name="legend-font-preset" value={font.id} checked={fontPreference.presetId === font.id}
            disabled={!font.isAvailable} onChange={() => fontPreference.onChange(font.id)} />
          <span><strong>{font.label}</strong><small>{legendFontDisplayName(font.id, t)}</small>
            {!font.isAvailable && <small className="legend-font-deployment-note">{t('settings.legendFont.deploymentRequired')}</small>}</span>
          {fontPreference.presetId === font.id && <span className="font-choice-check" aria-hidden="true">✓</span>}
        </label>)}
      </fieldset> : <p className="settings-help"><a href="/?editor">{t('settings.legendFont.openEditor')}</a> · {t('settings.legendFont.unavailable')}</p>}
    </section>}
  </div>
  return <section className="settings-root"><h3>{t('settings.title')}</h3>
    <InspectorAccordion open={open} onOpenChange={onOpenChange} className="settings-accordion"
      items={SETTINGS_SECTIONS.map(item => ({ id: item.id, label: t(item.labelKey), summary: summary(item.id), content: () => content(item.id) }))} />
  </section>
}
