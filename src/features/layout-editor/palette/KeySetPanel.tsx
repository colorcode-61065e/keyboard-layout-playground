import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent, PointerEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ChoiceGroup } from '../../../shared/ui/ChoiceGroup'
import { StudioIcon } from '../../../shared/ui/StudioIcon'
import { BLANK_SET_MAX, BLANK_SET_MIN, createKeySet, KEY_SET_IDS, keySetKeys } from './keySets'
import type { KeySet, KeySetId, KeySetSettings, PlacementItem } from './keySets'
import { KEY_PITCHES } from './keyPitch'
import { keySetDetail, keySetName } from './keySetText'
import { revealPalettePreset } from './paletteFocus'
import type { PlacementAppearance } from '../placement/interactions'

/** The sets' state, kept while the page is open. */
export interface KeySetPaletteState {
  /** The set being placed. */
  readonly selectedId?: KeySetId
  /** The set chosen last, whose settings show. */
  readonly currentId: KeySetId
  readonly settings: KeySetSettings
  readonly onSettingsChange: (settings: KeySetSettings) => void
  /** Of the placement of a set; idle for a single key. */
  readonly phase: PlacementAppearance['phase']
}

const THUMBNAIL = { width: 72, height: 26, unit: 8 }

/** The arrangement alone, without legends: too small for the key artwork. */
function SetThumbnail({ id, settings: { columns, rows } }: { id: KeySetId; settings: KeySetSettings }) {
  const { keys, width, height } = useMemo(() => {
    const keys = keySetKeys(id, { columns, rows })
    return { keys, width: Math.max(...keys.map(key => key.x + key.width)), height: Math.max(...keys.map(key => key.y + key.height)) }
  }, [id, columns, rows])
  const unit = Math.min(THUMBNAIL.width / width, THUMBNAIL.height / height, THUMBNAIL.unit)
  // Where the keys are only a pixel or two, the gap gives way before they do.
  const gap = Math.min(1, unit * .25) / unit
  return <svg className="key-set-thumbnail" aria-hidden="true" focusable="false" width={width * unit} height={height * unit}
    viewBox={`0 0 ${width} ${height}`}>
    {keys.map((key, index) => <rect key={index} x={key.x + gap / 2} y={key.y + gap / 2}
      width={key.width - gap} height={key.height - gap} rx={.15} />)}
  </svg>
}

function Stepper({ label, value, decrease, increase, disabled, onChange }: {
  label: string; value: number; decrease: string; increase: string; disabled: boolean; onChange: (value: number) => void
}) {
  const labelId = useId()
  // Not `disabled` at the limit: that would drop the focus, and Escape with it.
  const step = (name: string, icon: 'minus' | 'plus', next: number) => {
    const atLimit = next < BLANK_SET_MIN || next > BLANK_SET_MAX
    return <button type="button" aria-label={name} disabled={disabled} aria-disabled={atLimit || undefined}
      onClick={() => { if (!atLimit) onChange(next) }}><StudioIcon name={icon} size={20} /></button>
  }
  return <div className="key-set-stepper" role="group" aria-labelledby={labelId}>
    <span id={labelId} className="key-set-label">{label}</span>
    <div className="key-set-stepper-track">
      {step(decrease, 'minus', value - 1)}
      <output aria-live="polite">{value}</output>
      {step(increase, 'plus', value + 1)}
    </div>
  </div>
}

export function KeySetPanel({ state, disabled, variant, kindChoice, beginPalettePointer, handlePresetClick }: {
  state: KeySetPaletteState
  disabled: boolean
  /** `card`: the PC's, with the texts, folded to the chosen set while it waits to be placed. `sheet`: the phone's. */
  variant: 'card' | 'sheet'
  /** The switch to the single keys. */
  kindChoice: ReactNode
  beginPalettePointer: (item: PlacementItem, event: PointerEvent<HTMLButtonElement>) => void
  handlePresetClick: (item: PlacementItem, event: MouseEvent<HTMLButtonElement>) => void
}) {
  const { t } = useTranslation()
  const { settings, onSettingsChange, selectedId, currentId, phase } = state
  const list = useRef<HTMLDivElement>(null)
  const chooseAnother = useRef<HTMLButtonElement>(null)
  const sets = useMemo(() => KEY_SET_IDS.map((id): KeySet => createKeySet(id, settings)), [settings])
  const current = sets.find(set => set.id === currentId)!
  // Folded by the click, not by the placement that starts at the pointerup before it: a card that is gone gets no click.
  const [cards, setCards] = useState<'shown' | 'folded' | 'reopened'>('shown')
  if (phase === 'idle' && cards !== 'shown') setCards('shown')
  const folded = cards === 'folded' && (phase === 'armed' || phase === 'placing')
  // The keyboard's focus follows what replaces the element it was on; Escape needs it inside the editor.
  const wasFolded = useRef(false)
  const focusInCards = useRef(false)
  useLayoutEffect(() => {
    if (wasFolded.current === folded) return
    wasFolded.current = folded
    if (folded) { if (focusInCards.current) chooseAnother.current?.focus({ preventScroll: true }) }
    else if (document.activeElement === document.body) list.current?.querySelector<HTMLElement>('[data-current]')?.focus({ preventScroll: true })
  }, [folded])
  useLayoutEffect(() => {
    const card = list.current?.querySelector<HTMLButtonElement>('[data-current]')
    if (card) revealPalettePreset(card)
  }, [currentId, selectedId, folded])
  const setName = t(`palette.sets.names.${current.id}`)
  return <section className="key-palette" data-kind="set" data-variant={variant} aria-label={t('palette.title')}
    data-folded={folded || undefined} data-below-banner={cards !== 'shown' || phase === 'drag' || undefined}>
    {folded ? <div className="key-set-chosen">
      <h3>{setName}</h3>
      <button type="button" ref={chooseAnother} className="palette-cancel" data-inspector-navigation="" data-lifecycle-intent=""
        onClick={() => setCards('reopened')}>{t('palette.sets.chooseAnother')}</button>
    </div> : <>
      {kindChoice}
      {variant === 'card' && <p className="key-palette-help key-set-instruction">{t('palette.sets.instruction')}</p>}
      <div className="key-palette-presets key-set-list" data-lifecycle-intent="" ref={list}>
        {sets.map(set => <button type="button" className="key-palette-preset key-set-card" key={set.id}
          data-inspector-navigation="" data-lifecycle-intent="" aria-label={t('palette.place', { preset: keySetName(set, t) })}
          aria-pressed={selectedId === set.id} data-current={set.id === currentId || undefined} disabled={disabled}
          // A pointer focuses the card as it is pressed: moving the row then would pull it from under the finger.
          onFocus={event => { if (event.currentTarget.matches(':focus-visible')) revealPalettePreset(event.currentTarget) }}
          onPointerDown={event => beginPalettePointer(set, event)}
          onClick={event => {
            focusInCards.current = document.activeElement === event.currentTarget
            handlePresetClick(set, event)
            if (variant === 'card') setCards('folded')
          }}>
          <span className="key-set-picture"><SetThumbnail id={set.id} settings={settings} /></span>
          <span className="key-set-name">{t(`palette.sets.cards.${set.id}`)}</span>
        </button>)}
      </div>
    </>}
    <div className="key-set-settings" role="group" aria-label={t('palette.sets.settings', { name: setName })}>
      {current.id === 'blank' && <div className="key-set-steppers">
        <Stepper label={t('palette.sets.columns')} value={settings.columns} disabled={disabled}
          decrease={t('palette.sets.fewerColumns')} increase={t('palette.sets.moreColumns')}
          onChange={columns => onSettingsChange({ ...settings, columns })} />
        <Stepper label={t('palette.sets.rows')} value={settings.rows} disabled={disabled}
          decrease={t('palette.sets.fewerRows')} increase={t('palette.sets.moreRows')}
          onChange={rows => onSettingsChange({ ...settings, rows })} />
      </div>}
      <div className="key-set-pitch">
        <span className="key-set-label" aria-hidden="true">{t('palette.sets.pitch')}</span>
        <ChoiceGroup variant="segment" label={t('palette.sets.pitch')} hideLabel value={settings.pitch} disabled={disabled}
          options={KEY_PITCHES.map(pitch => ({ value: pitch, label: pitch }))}
          onChange={pitch => onSettingsChange({ ...settings, pitch })} />
      </div>
      {current.id !== 'blank' && <label className="key-set-legends"><input type="checkbox" checked={settings.legends} disabled={disabled}
        onChange={event => onSettingsChange({ ...settings, legends: event.currentTarget.checked })} />{t('palette.sets.legends')}</label>}
      {variant === 'card' && <p className="key-set-detail">{keySetDetail(current, t)}</p>}
    </div>
  </section>
}
