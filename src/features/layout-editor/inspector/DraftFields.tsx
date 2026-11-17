import { useState } from 'react'
import type { PropertyTransactionStatus } from '../../../core/editor/propertyTransaction'
import { acceptDraft, cancelDraft, createFieldDraft, draftIntent, failDraft, typeInDraft } from './draft'
import { formatInspectorNumber, formatMeasurement, parseFiniteDraft, parseMeasurement } from './measurement'
import { useTranslation } from 'react-i18next'
import '../../../shared/i18n/i18n'

export type TextCommit = (value: string) => PropertyTransactionStatus

export function DraftTextField({ label, formalDisplay, disabled, inputMode, parse, commit, placeholder, applyLabel, ariaLabel = label }: {
  label: string
  formalDisplay: string
  ariaLabel?: string
  placeholder?: string
  applyLabel?: string
  disabled: boolean
  inputMode?: 'decimal' | 'text'
  parse?: (value: string) => { ok: true; value: string } | { ok: false; message: string; errorId?: string; values?: Readonly<Record<string, string | number>> }
  commit: TextCommit
}) {
  const { t } = useTranslation()
  const [state, setState] = useState(() => createFieldDraft(formalDisplay))
  const attempt = () => {
    if (draftIntent(state, 'blur') !== 'commit' || disabled) return
    const parsed = parse?.(state.value) ?? { ok: true as const, value: state.value }
    if (!parsed.ok) { setState(failDraft(state, parsed.message, parsed.errorId, parsed.values)); return }
    const status = commit(parsed.value)
    if (status === 'rejected') setState(failDraft(state, 'This value cannot be committed.', 'settings.error.rejected'))
    else setState(status === 'noop' ? createFieldDraft(formalDisplay) : acceptDraft(state))
  }
  const keyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && draftIntent(state, 'enter') === 'commit') { event.preventDefault(); attempt() }
    else if (event.key === 'Escape' && draftIntent(state, 'escape') === 'discard') { event.preventDefault(); setState(cancelDraft(state)) }
  }
  return <><label className="inspector-field"><span>{label}</span><input aria-label={ariaLabel} placeholder={placeholder}
    inputMode={inputMode} value={state.value} disabled={disabled} aria-invalid={!!state.error || undefined}
    onChange={event => setState(typeInDraft(state, event.target.value))} onBlur={applyLabel ? undefined : attempt} onKeyDown={keyDown} />
    {state.error && <small className="inspector-field-error">{state.errorId ? t(state.errorId, state.errorValues) : state.error}</small>}</label>
    {applyLabel && <button type="button" disabled={disabled || !state.dirty} onClick={attempt}>{applyLabel}</button>}</>
}

export function NumericField({ label, valueU, unit, positive = false, minU, disabled, onCommit }: {
  label: string; valueU: number; unit: 'u' | 'mm'; positive?: boolean; minU?: number; disabled: boolean
  onCommit: (valueU: number) => PropertyTransactionStatus
}) {
  const display = formatMeasurement(valueU, unit)
  return <DraftTextField key={`${display}:${disabled}`} label={`${label} (${unit})`} formalDisplay={display}
    inputMode="decimal" disabled={disabled} parse={draft => {
      const result = parseMeasurement(draft, unit)
      if (!result.ok) return { ...result, errorId: 'settings.error.finite' }
      if (minU !== undefined && result.valueU < minU) return { ok: false, message: 'Use at least ' + minU + 'u.', errorId: 'settings.error.minimum', values: { minimum: minU } }
      if (positive && result.valueU <= 0) return { ok: false, message: 'Use a value greater than 0.', errorId: 'settings.error.positive' }
      return { ok: true, value: String(result.valueU) }
    }} commit={value => onCommit(Number(value))} />
}

export function NumberField({ label, value, disabled, onCommit }: {
  label: string; value: number; disabled: boolean; onCommit: (value: number) => PropertyTransactionStatus
}) {
  const display = formatInspectorNumber(value)
  return <DraftTextField key={`${display}:${disabled}`} label={label} formalDisplay={display}
    inputMode="decimal" disabled={disabled} parse={draft => {
      const parsed = parseFiniteDraft(draft)
      return parsed === undefined ? { ok: false, message: 'Enter a finite number.', errorId: 'settings.error.finite' } : { ok: true, value: String(parsed) }
    }} commit={draft => onCommit(Number(draft))} />
}
