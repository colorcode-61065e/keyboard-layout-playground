import { useEffect, useId, useRef, useState } from 'react'
import { ESCAPE_RANK, useEscapeLayer } from '../../../shared/ui/escapeLayers'
import type { CSSProperties, PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import '../../../shared/i18n/i18n'
import { Slider } from '../../../shared/ui/Slider'
import { StudioIcon } from '../../../shared/ui/StudioIcon'
import { hexToRgb, hsvToHex, hsvToRgb, rgbToHex, rgbToHsv } from './colorConversion'
import type { HsvColor, RgbColor } from './colorConversion'
import './colorPicker.css'

interface ColorPickerTriggerProps {
  value?: string
  stateLabel?: string
  disabled: boolean
  ariaLabel: string
  describedBy?: string
  title?: string
  commit: (color: string) => unknown
}

const validChannel = (value: string) => /^(0|[1-9]\d{0,2})$/.test(value) && Number(value) <= 255

export function ColorPickerTrigger({ value, stateLabel, disabled, ariaLabel, describedBy, title, commit }: ColorPickerTriggerProps) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const { t } = useTranslation()
  const dismiss = () => {
    setOpen(false)
    queueMicrotask(() => { if (trigger.current?.isConnected) trigger.current.focus() })
  }
  return <span className="color-picker-control" data-color-state={stateLabel}>
    <button ref={trigger} type="button" className="inspector-color-picker" aria-label={ariaLabel}
      aria-describedby={describedBy} aria-haspopup="dialog" aria-expanded={open} title={title}
      disabled={disabled} onClick={() => setOpen(true)}>
      <span className={`color-picker-swatch${stateLabel ? ' color-mixed-swatch' : ''}`}
        style={value && !stateLabel ? { backgroundColor: value } : undefined} aria-hidden="true" />
    </button>
    {open && createPortal(<ColorPickerDialog original={value} stateLabel={stateLabel} title={t('colorPicker.title')}
      onDismiss={dismiss} onApply={color => {
        if (commit(color) !== 'rejected') dismiss()
      }} />, document.body)}
  </span>
}

/** The hue circle laid out from 0° to 360°, set in colorPicker.css. */
const HUE_RAMP = 'var(--color-picker-hue-ramp)'

function ColorPickerDialog({ original, stateLabel, title, onDismiss, onApply }: {
  original?: string; stateLabel?: string; title: string
  onDismiss: () => void; onApply: (color: string) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const activePointer = useRef<number | null>(null)
  const initial = hexToRgb(original ?? '')
  const initialHex = initial ? rgbToHex(initial) : '#000000'
  const [hsv, setHsv] = useState<HsvColor>(() => rgbToHsv(initial ?? { r: 0, g: 0, b: 0 }))
  const [validHex, setValidHex] = useState(initialHex)
  const [hexDraft, setHexDraft] = useState(initialHex)
  const [rgbDraft, setRgbDraft] = useState(() => {
    const rgb = initial ?? { r: 0, g: 0, b: 0 }
    return { r: String(rgb.r), g: String(rgb.g), b: String(rgb.b) }
  })
  const [valid, setValid] = useState(true)

  // In front of everything on the Escape stack. The picker is drawn on the body but sits inside a sheet in
  // React's tree, so Escape must not reach the sheet's handling: the stack closes only the picker.
  useEscapeLayer(true, ESCAPE_RANK.dialog, onDismiss)
  useEffect(() => {
    const node = dialog.current
    if (node?.showModal && !node.open) node.showModal()
    return () => { if (node?.open && node.close) node.close() }
  }, [])

  const fromHsv = (next: HsvColor) => {
    const rgb = hsvToRgb(next), hex = rgbToHex(rgb)
    setHsv(next); setValidHex(hex); setHexDraft(hex)
    setRgbDraft({ r: String(rgb.r), g: String(rgb.g), b: String(rgb.b) }); setValid(true)
  }
  const fromRgb = (rgb: RgbColor) => {
    const next = rgbToHsv(rgb)
    // Hue is undefined for gray/black; retain the chosen hue for later saturation changes.
    setHsv({ ...next, h: next.s === 0 || next.v === 0 ? hsv.h : next.h })
    const hex = rgbToHex(rgb); setValidHex(hex); setHexDraft(hex); setValid(true)
    setRgbDraft({ r: String(rgb.r), g: String(rgb.g), b: String(rgb.b) })
  }
  const changeHex = (raw: string) => {
    setHexDraft(raw.toUpperCase())
    const rgb = hexToRgb(raw)
    if (rgb) fromRgb(rgb)
    else setValid(false)
  }
  const changeRgb = (channel: keyof RgbColor, raw: string) => {
    const next = { ...rgbDraft, [channel]: raw }
    setRgbDraft(next)
    if (Object.values(next).every(validChannel)) fromRgb({ r: Number(next.r), g: Number(next.g), b: Number(next.b) })
    else setValid(false)
  }
  const pickSv = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    fromHsv({ h: hsv.h, s: Math.max(0, Math.min(100, (event.clientX - rect.left) / rect.width * 100)),
      v: Math.max(0, Math.min(100, (rect.bottom - event.clientY) / rect.height * 100)) })
  }
  const finishPointer = (event: PointerEvent<HTMLDivElement>) => {
    if (activePointer.current !== event.pointerId) return
    activePointer.current = null
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }
  const hueColor = hsvToHex({ h: hsv.h, s: 100, v: 100 })
  const indicator = { left: `${hsv.s}%`, top: `${100 - hsv.v}%` } as CSSProperties
  return <dialog ref={dialog} className="color-picker-dialog" aria-labelledby={`${id}-title`}
    onCancel={event => { event.preventDefault(); onDismiss() }}>
    <header><h2 id={`${id}-title`}>{title}</h2><button type="button" className="color-picker-close"
      aria-label={t('colorPicker.close')} onClick={onDismiss}><StudioIcon name="close" /></button></header>
    <div className="color-picker-body">
      <div className="color-picker-sv" role="img" aria-label={t('colorPicker.svArea')}
        style={{ backgroundColor: hueColor }}
        onPointerDown={event => { activePointer.current = event.pointerId; event.currentTarget.setPointerCapture?.(event.pointerId); pickSv(event) }}
        onPointerMove={event => { if (activePointer.current === event.pointerId) pickSv(event) }}
        onPointerUp={finishPointer} onPointerCancel={finishPointer} onLostPointerCapture={event => { if (activePointer.current === event.pointerId) activePointer.current = null }}>
        <span className="color-picker-sv-white" /><span className="color-picker-sv-black" />
        <span className="color-picker-sv-indicator" style={indicator} />
      </div>
      {/* Hue, saturation and value as sliders on their own colour ramps; saturation and value also take exact numbers. */}
      <div className="color-picker-hue">
        <div className="inspector-slider-heading"><span aria-hidden="true">{t('colorPicker.hue')}</span>
          <output className="inspector-slider-value" aria-hidden="true">{Math.round(hsv.h) % 360}°</output></div>
        <Slider label={t('colorPicker.hue')} min={0} max={359} step={1} value={Math.round(hsv.h) % 360}
          trackBackground={HUE_RAMP} thumbColor={hueColor} valueText={value => `${value ?? Math.round(hsv.h) % 360}°`}
          onInput={value => fromHsv({ ...hsv, h: value })} onCommit={value => fromHsv({ ...hsv, h: value })} />
      </div>
      <div className="color-picker-sv-values">
        {(['s', 'v'] as const).map(channel => {
          const label = t(channel === 's' ? 'colorPicker.saturation' : 'colorPicker.value')
          const ramp = channel === 's'
            ? `linear-gradient(to right, ${hsvToHex({ ...hsv, s: 0 })}, ${hsvToHex({ ...hsv, s: 100 })})`
            : `linear-gradient(to right, #000000, ${hsvToHex({ ...hsv, v: 100 })})`
          const set = (value: number) => fromHsv({ ...hsv, [channel]: value })
          return <div key={channel} className="color-picker-channel">
            <span className="color-picker-channel-label" aria-hidden="true">{label}</span>
            <Slider label={label} min={0} max={100} step={1} value={Math.round(hsv[channel])} trackBackground={ramp} thumbColor={validHex}
              valueText={value => `${value ?? Math.round(hsv[channel])}%`} onInput={set} onCommit={set} />
            <label><span className="color-picker-channel-unit" aria-hidden="true">%</span>
              <input type="number" min="0" max="100" aria-label={label} value={Math.round(hsv[channel])}
                onChange={event => set(Number(event.target.value))} /></label>
          </div>
        })}
      </div>
      <div className="color-picker-previews">
        <div><span>{t('colorPicker.current')}</span><span className={`color-picker-preview${stateLabel ? ' color-mixed-swatch' : ''}`}
          style={!stateLabel ? { backgroundColor: initialHex } : undefined} aria-label={stateLabel || initialHex} /></div>
        <div><span>{t('colorPicker.new')}</span><span className="color-picker-preview" style={{ backgroundColor: validHex }} aria-label={validHex} /></div>
      </div>
      <label className="color-picker-hex">{t('colorPicker.hex')}<input autoFocus value={hexDraft} aria-invalid={!hexToRgb(hexDraft) || undefined}
        onChange={event => changeHex(event.target.value)} spellCheck={false} /></label>
      <div className="color-picker-rgb">{(['r', 'g', 'b'] as const).map(channel => <label key={channel}>
        <span aria-hidden="true">{t(`colorPicker.${channel}`)}</span><input inputMode="numeric" value={rgbDraft[channel]}
          aria-label={t(`colorPicker.${channel}Name`)}
          aria-invalid={!validChannel(rgbDraft[channel]) || undefined} onChange={event => changeRgb(channel, event.target.value)} />
      </label>)}</div>
      {!valid && <p className="color-picker-error" role="alert">{t('colorPicker.invalid')}</p>}
    </div>
    <footer><button type="button" onClick={onDismiss}>{t('common.actions.cancel')}</button>
      <button type="button" className="color-picker-apply" disabled={!valid} onClick={() => onApply(validHex)}>{t('common.actions.apply')}</button></footer>
  </dialog>
}
