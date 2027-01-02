import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent, PointerEvent } from 'react'
import { createDefaultLayout, createDefaultPart } from '../../../core/model/defaults'
import { layoutItems } from '../../../core/model/items'
import { computeSelectionBounds } from '../../../core/geometry/selection'
import { computeLayoutVisual } from '../../../core/rendering/layoutVisual'
import type { LegendFontRenderSpec } from '../../../core/rendering/types'
import { LayoutArtwork } from '../rendering/LayoutArtwork'
import { createKeyFromPalettePreset, KEY_PALETTE_PRESETS, PART_PALETTE_PRESETS } from './presets'
import type { KeyPalettePreset, PartPalettePreset } from './presets'
import { KeySetPanel } from './KeySetPanel'
import type { KeySetPaletteState } from './KeySetPanel'
import { isPartPreset } from './keySets'
import type { PlacementItem } from './keySets'
import { ChoiceGroup } from '../../../shared/ui/ChoiceGroup'
import { wholeText } from '../../../shared/ui/wholeText'
import './palette.css'
import { revealPalettePreset } from './paletteFocus'
import { useTranslation } from 'react-i18next'
import '../../../shared/i18n/i18n'

function PresetThumbnail({ preset, namespace, legendFont }: {
  preset: KeyPalettePreset | PartPalettePreset; namespace: string; legendFont?: LegendFontRenderSpec
}) {
  const { visual, bounds } = useMemo(() => {
    const layout = createDefaultLayout({ name: 'Palette thumbnail' })
    const position = { x: 0, y: 0 }
    if (isPartPreset(preset)) layout.parts = [createDefaultPart(preset.part, { id: 'thumbnail', position })]
    else layout.keys = [createKeyFromPalettePreset(preset, 'thumbnail', position)]
    return { visual: computeLayoutVisual(layout, { legendFont }), bounds: computeSelectionBounds(layoutItems(layout))! }
  }, [preset, legendFont])
  const padding = .12
  return <svg className="key-palette-thumbnail" aria-hidden="true" focusable="false"
    viewBox={[bounds.minX - padding, bounds.minY - padding,
      bounds.maxX - bounds.minX + padding * 2, bounds.maxY - bounds.minY + padding * 2].join(' ')}>
    <LayoutArtwork visual={visual} resourceNamespace={namespace} />
  </svg>
}

/**
 * Shape-only palette of keys, the sets of keys when `sets` is given, and the parts that are not keys. Size labels never become Legend or Formal metadata.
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
  const [kind, setKind] = useState<'key' | 'set' | 'part'>('key')
  // The sets have a panel of their own, so the switch is built anew in it: the focus goes on to the new one, for the arrow keys.
  const root = useRef<HTMLDivElement>(null)
  const shownKind = useRef(kind)
  useLayoutEffect(() => {
    if (shownKind.current === kind) return
    shownKind.current = kind
    if (document.activeElement === document.body) root.current?.querySelector<HTMLElement>('.key-palette-kind input:checked')?.focus({ preventScroll: true })
  }, [kind])
  const kindChoice = <ChoiceGroup variant="segment" className="key-palette-kind" label={t('palette.kind.label')} hideLabel
    value={kind} disabled={disabled} options={(sets ? ['key', 'set', 'part'] as const : ['key', 'part'] as const).map(value => ({ value, label: t(`palette.kind.${value}`) }))}
    onChange={value => { cancelPlacement?.(); setKind(value) }} />
  if (sets && kind === 'set') return <div className="key-palette-root" ref={root}><KeySetPanel state={sets} disabled={disabled} variant={variant} kindChoice={kindChoice}
    beginPalettePointer={beginPalettePointer} handlePresetClick={handlePresetClick} /></div>
  const button = (preset: KeyPalettePreset | PartPalettePreset, label: string) => <button type="button" className="key-palette-preset" key={preset.id}
    data-inspector-navigation="" data-lifecycle-intent="" aria-label={t('palette.place', { preset: label })}
    aria-pressed={selectedPresetId === preset.id} disabled={disabled}
    onFocus={event => revealPalettePreset(event.currentTarget)}
    onPointerDown={event => beginPalettePointer(preset, event)}
    onClick={event => handlePresetClick(preset, event)}>
    <PresetThumbnail preset={preset} namespace={namespace + '-' + preset.id} legendFont={legendFont} />
    <span>{label}</span>
  </button>
  return <div className="key-palette-root" ref={root}><section className="key-palette" data-kind={kind} data-variant={variant} aria-label={t('palette.title')}>
    {kindChoice}
    <div className="key-palette-instruction">
      <p className="key-palette-help" role="status">{placementLabel ? t('palette.placement', { preset: placementLabel }) : t('palette.instruction')}</p>
      {cancelPlacement && placementLabel && <button type="button" className="palette-cancel" data-inspector-navigation data-lifecycle-intent
        onClick={cancelPlacement}>{wholeText(t('palette.cancel'))}</button>}
    </div>
    <div className="key-palette-presets" data-lifecycle-intent>
      {kind === 'part' ? PART_PALETTE_PRESETS.map(preset => button(preset, t(`palette.parts.${preset.part}`)))
        : KEY_PALETTE_PRESETS.map(preset => button(preset, preset.label))}
    </div>
  </section></div>
}
