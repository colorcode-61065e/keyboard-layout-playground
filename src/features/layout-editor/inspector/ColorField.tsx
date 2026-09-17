import { useCallback, useId } from 'react'
import type { ReactNode } from 'react'
import { isCanonicalColor } from '../../../core/validation/layout'
import type { TextCommit } from './DraftFields'
import { DraftTextField } from './DraftFields'
import { attachColorPickerCommit } from './colorPicker'

export function ColorField({ label, value, stateLabel, disabled, commit, children, applyLabel, ariaLabel = label }: {
  label: string; value?: string; stateLabel?: 'Mixed' | 'Unset' | 'Not applicable'
  disabled: boolean; commit: TextCommit; children?: ReactNode; applyLabel?: string; ariaLabel?: string
}) {
  const id = useId()
  const canonical = value !== undefined && isCanonicalColor(value)
  // This black seed belongs only to the native picker. It never represents the selected Keys.
  const pickerSeed = canonical ? value.toLowerCase() : '#000000'
  const bindPicker = useCallback((node: HTMLInputElement | null) => {
    if (node) return attachColorPickerCommit(node, commit)
  }, [commit])
  return <div className="inspector-color-field">
    {children ?? <div className="color-text-control"><DraftTextField key={JSON.stringify([label, value, stateLabel, disabled])}
      label={label} ariaLabel={ariaLabel} formalDisplay={value ?? ''} placeholder={stateLabel} disabled={disabled}
      commit={commit} applyLabel={applyLabel} /></div>}
    {(canonical || stateLabel !== undefined) && <span className="color-picker-control" data-color-state={stateLabel}>
      <input key={JSON.stringify([value, stateLabel, disabled])} ref={bindPicker} className="inspector-color-picker" type="color"
        aria-label={ariaLabel + ' picker'} aria-describedby={stateLabel ? id : undefined}
        title={stateLabel ? stateLabel + ' — choose a new color' : undefined}
        defaultValue={pickerSeed} disabled={disabled} />
      {stateLabel && <span className="color-mixed-swatch" aria-hidden="true" />}
    </span>}
    {stateLabel && <small id={id} className="color-state-label">{stateLabel}{!disabled && ' · Choose a color; picker start color is temporary.'}</small>}
  </div>
}
