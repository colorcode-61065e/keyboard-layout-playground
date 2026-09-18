import { useId, useMemo } from 'react'
import type { MouseEvent, PointerEvent } from 'react'
import { createDefaultLayout } from '../../../core/model/defaults'
import { computeSelectionBounds } from '../../../core/geometry/selection'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import type { LegendFontRenderSpec } from '../../../core/rendering/types'
import { LayoutArtwork } from '../rendering/LayoutArtwork'
import { createKeyFromPalettePreset, KEY_PALETTE_PRESETS } from './presets'
import type { KeyPalettePreset } from './presets'
import './palette.css'
import { revealPalettePreset } from './paletteFocus'

function PresetThumbnail({ preset, namespace, legendFont }: {
  preset: KeyPalettePreset; namespace: string; legendFont?: LegendFontRenderSpec
}) {
  const { visual, bounds } = useMemo(() => {
    const layout = createDefaultLayout({ name: 'Palette thumbnail' })
    layout.keys = [createKeyFromPalettePreset(preset, 'thumbnail', { x: 0, y: 0 })]
    return { visual: computeLayoutVisual(layout, { legendFont }), bounds: computeSelectionBounds(layout.keys)! }
  }, [preset, legendFont])
  const padding = .12
  return <svg className="key-palette-thumbnail" aria-hidden="true" focusable="false"
    viewBox={[bounds.minX - padding, bounds.minY - padding,
      bounds.maxX - bounds.minX + padding * 2, bounds.maxY - bounds.minY + padding * 2].join(' ')}>
    <LayoutArtwork visual={visual} resourceNamespace={namespace} />
  </svg>
}

/** Shape-only palette. Size labels never become Legend or Formal metadata. */
export function KeyPalette({ selectedPresetId, disabled = false, legendFont,
  beginPalettePointer, handlePresetClick, placementLabel, cancelPlacement }: {
  placementLabel?: string
  cancelPlacement?: () => void
  selectedPresetId?: string
  disabled?: boolean
  legendFont?: LegendFontRenderSpec
  beginPalettePointer: (preset: KeyPalettePreset, event: PointerEvent<HTMLButtonElement>) => void
  handlePresetClick: (preset: KeyPalettePreset, event: MouseEvent<HTMLButtonElement>) => void
}) {
  const namespace = 'palette-' + useId()
  return <section className="key-palette" aria-label="Key Palette">
    <div className="key-palette-instruction">
      <p className="key-palette-help" role="status">{placementLabel ? `Place ${placementLabel} · Escape to cancel` : 'Drag to canvas, or select then click / tap.'}</p>
      {cancelPlacement && <button type="button" className="palette-cancel" data-inspector-navigation data-lifecycle-intent
        disabled={!placementLabel} style={{ visibility: placementLabel ? 'visible' : 'hidden' }} onClick={cancelPlacement}>Cancel</button>}
    </div>
    <div className="key-palette-presets" data-lifecycle-intent>
      {KEY_PALETTE_PRESETS.map(preset => <button type="button" className="key-palette-preset" key={preset.id}
        data-inspector-navigation="" data-lifecycle-intent="" aria-label={'Place ' + preset.label}
        aria-pressed={selectedPresetId === preset.id} disabled={disabled}
        onFocus={event => revealPalettePreset(event.currentTarget)}
        onPointerDown={event => beginPalettePointer(preset, event)}
        onClick={event => handlePresetClick(preset, event)}>
        <PresetThumbnail preset={preset} namespace={namespace + '-' + preset.id} legendFont={legendFont} />
        <span>{preset.label}</span>
      </button>)}
    </div>
  </section>
}
