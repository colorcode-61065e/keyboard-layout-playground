import type { SelectionState } from '../core/editor/selectionState'
import { useMemo } from 'react'
import type { KeyboardLayout } from '../core/model/layout'
import type { TomlImportIssue } from '../core/io/toml/types'
import type { InspectorTab } from '../features/layout-editor/inspector/inspectorNavigation'
import { EditorViewport, type PhoneChrome } from '../features/layout-editor/viewport/EditorViewport'
import { legendFontExternalRenderSpec, legendFontRenderSpec, resolveLegendFontPreset } from '../shared/legend-fonts/registry'
import { useDisplayPreference } from './useDisplayPreference'
import type { ImportInput, ImportSample } from '../features/layout-editor/io/importSession'
import { useTranslation } from 'react-i18next'
import type { ReactNode } from 'react'

/** App boundary: presets/storage resolve here, never in the Formal Model or Core renderer. */
export function DisplayPreferenceEditor({ layout, initialInspectorTab, initialSelection, showLifecycleStatus = false, importSamples, documentSession, onLayoutChange, utilityTrailing, initialImport, initialImportIssues, phone }: {
  phone?: PhoneChrome
  documentSession?: object
  initialImport?: ImportInput
  initialImportIssues?: readonly TomlImportIssue[]
  importSamples?: readonly ImportSample[]
  showLifecycleStatus?: boolean
  layout: KeyboardLayout; initialInspectorTab?: InspectorTab; initialSelection?: SelectionState
  onLayoutChange?: (layout: KeyboardLayout) => void
  utilityTrailing?: ReactNode
}) {
  const { t } = useTranslation()
  const preference = useDisplayPreference()
  const preset = useMemo(() => resolveLegendFontPreset(preference.presetId), [preference.presetId])
  const font = useMemo(() => legendFontRenderSpec(preset), [preset])
  const exportFont = useMemo(() => legendFontExternalRenderSpec(preset), [preset])
  return <EditorViewport layout={layout} documentSession={documentSession} importSamples={importSamples} initialSelection={initialSelection} onLayoutChange={onLayoutChange} legendFont={font} fontPreference={preference} utilityTrailing={utilityTrailing} phone={phone} initialImport={initialImport} initialImportIssues={initialImportIssues}
    exportLegendFont={exportFont} exportFontPreset={preset}
    initialInspectorTab={initialInspectorTab} initialState={{ centerWorld: { x: 4.5, y: 2.5 }, pixelsPerU: 64 }}
    label={t('viewport.label')} showInspector showMoveStatus={showLifecycleStatus} showLifecycleStatus={showLifecycleStatus} />
}
