import { useState } from 'react'
import { readLegendFontPreference, writeLegendFontPreference } from './displayPreference'
import type { LegendFontPreferenceControl, LegendFontPresetId } from '../shared/legend-fonts/registry'

export function useDisplayPreference(): LegendFontPreferenceControl {
  const [presetId, setPresetId] = useState(readLegendFontPreference)
  return { presetId, onChange: (id: LegendFontPresetId) => {
    setPresetId(id)
    // Persistence is best effort; a storage error cannot block editing or this session's preference.
    writeLegendFontPreference(id)
  } }
}
