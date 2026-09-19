import type { SelectionState } from '../core/editor/selectionState'
import { useMemo } from 'react'
import type { KeyboardLayout } from '../core/model/layout'
import type { InspectorTab } from '../features/layout-editor/inspector/inspectorNavigation'
import { EditorViewport } from '../features/layout-editor/viewport/EditorViewport'
import { legendFontRenderSpec, resolveLegendFontPreset } from '../shared/legend-fonts/registry'
import { useDisplayPreference } from './useDisplayPreference'
import type { ImportSample } from '../features/layout-editor/io/importSession'

/** App boundary: presets/storage resolve here, never in the Formal Model or Core renderer. */
export function DisplayPreferenceEditor({ layout, initialInspectorTab, initialSelection, showLifecycleStatus = false, importSamples, documentSession }: {
  documentSession?: object
  importSamples?: readonly ImportSample[]
  showLifecycleStatus?: boolean
  layout: KeyboardLayout; initialInspectorTab?: InspectorTab; initialSelection?: SelectionState
}) {
  const preference = useDisplayPreference()
  const font = useMemo(() => legendFontRenderSpec(resolveLegendFontPreset(preference.presetId)), [preference.presetId])
  return <EditorViewport layout={layout} documentSession={documentSession} importSamples={importSamples} initialSelection={initialSelection} legendFont={font} fontPreference={preference}
    initialInspectorTab={initialInspectorTab} initialState={{ centerWorld: { x: 4.5, y: 2.5 }, pixelsPerU: 64 }}
    label="Layout Editor" showInspector showMoveStatus showLifecycleStatus={showLifecycleStatus} />
}
