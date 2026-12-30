import { useId, useMemo, useState } from 'react'
import type { MouseEvent, PointerEvent } from 'react'
import { createDefaultLayout } from '../../../core/model/defaults'
import { computeSelectionBounds } from '../../../core/geometry/selection'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import type { LegendFontRenderSpec } from '../../../core/rendering/types'
import { LayoutArtwork } from '../rendering/LayoutArtwork'
import { createKeyFromPalettePreset, KEY_PALETTE_PRESETS } from './presets'
import type { KeyPalettePreset } from './presets'
import { KeySetPanel } from './KeySetPanel'
import type { KeySetPaletteState } from './KeySetPanel'
import type { PlacementItem } from './keySets'
import { ChoiceGroup } from '../../../shared/ui/ChoiceGroup'
import './palette.css'
import { revealPalettePreset } from './paletteFocus'
import { useTranslation } from 'react-i18next'
import '../../../shared/i18n/i18n'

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

/**
 * Shape-only palette, and the sets of keys when `sets` is given. Size labels never become Legend or Formal metadata.
 * It opens on the keys: what was shown is not kept once it closes.
 */
export function KeyPalette({ selectedPresetId, disabled = false, legendFont,
  beginPalettePointer, handlePresetClick, placementLabel, cancelPlacement, sets, variant = 'card' }: {
  sets?: KeySetPaletteState
  /** `sheet`: the phone's, where the set cards scroll above their settings and the texts are left out. */
  variant?: 'card' | 'sheet'
  placementLabel?: string
  cancelPlacement?: () => void
  selectedPresetId?: string
  disabled?: boolean
  legendFont?: LegendFontRenderSpec
  beginPalettePointer: (preset: PlacementItem, event: PointerEvent<HTMLButtonElement>) => void
  handlePresetClick: (preset: PlacementItem, event: MouseEvent<HTMLButtonElement>) => void
}) {
  const { t } = useTranslation()
  const namespace = 'palette-' + useId()
  const [kind, setKind] = useState<'key' | 'set'>('key')
  const kindChoice = sets && <ChoiceGroup variant="segment" className="key-palette-kind" label={t('palette.kind.label')} hideLabel
    value={kind} disabled={disabled} options={(['key', 'set'] as const).map(value => ({ value, label: t(`palette.kind.${value}`) }))}
    onChange={value => { cancelPlacement?.(); setKind(value) }} />
  if (sets && kind === 'set') return <section className="key-palette" data-kind="set" data-variant={variant} aria-label={t('palette.title')}>
    {kindChoice}
    {variant === 'card' && <p className="key-palette-help key-set-instruction">{t('palette.sets.instruction')}</p>}
    <KeySetPanel state={sets} disabled={disabled} showDetail={variant === 'card'}
      beginPalettePointer={beginPalettePointer} handlePresetClick={handlePresetClick} />
  </section>
  return <section className="key-palette" aria-label={t('palette.title')}>
    {kindChoice}
    <div className="key-palette-instruction">
      <p className="key-palette-help" role="status">{placementLabel ? t('palette.placement', { preset: placementLabel }) : t('palette.instruction')}</p>
      {cancelPlacement && placementLabel && <button type="button" className="palette-cancel" data-inspector-navigation data-lifecycle-intent
        onClick={cancelPlacement}>{t('palette.cancel')}</button>}
    </div>
    <div className="key-palette-presets" data-lifecycle-intent>
      {KEY_PALETTE_PRESETS.map(preset => <button type="button" className="key-palette-preset" key={preset.id}
        data-inspector-navigation="" data-lifecycle-intent="" aria-label={t('palette.place', { preset: preset.label })}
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
