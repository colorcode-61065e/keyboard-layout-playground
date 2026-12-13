import { useEffect } from 'react'
import type { LegendFontPreset } from './registry'
import { loadLegendFontFaces } from './slices'

/**
 * Loads the chosen preset's @font-face rules when it is chosen, or when the page opens with it saved. Neutral's
 * are not loaded here: they come after the first paint with the body's Japanese faces (main.tsx).
 */
export function useLegendFontFaces(preset: LegendFontPreset) {
  useEffect(() => { if (preset.id !== 'neutral') void loadLegendFontFaces(preset) }, [preset])
}
