import { useId } from 'react'
import type { ReactNode } from 'react'
import { isCanonicalColor } from '../../../core/validation/layout'
import type { TextCommit } from './DraftFields'
import { DraftTextField } from './DraftFields'
import { ColorPickerTrigger } from './StudioColorPicker'
import { useTranslation } from 'react-i18next'
import '../../../shared/i18n/i18n'

export function ColorField({ label, value, stateLabel, disabled, commit, children, applyLabel, ariaLabel = label }: {
  label: string; value?: string; stateLabel?: string
  disabled: boolean; commit: TextCommit; children?: ReactNode; applyLabel?: string; ariaLabel?: string
}) {
  const { t } = useTranslation()
  const id = useId()
  const canonical = value !== undefined && isCanonicalColor(value)
  return <div className="inspector-color-field">
    {children ?? <div className="color-text-control"><DraftTextField key={JSON.stringify([value, stateLabel, disabled])}
      label={label} ariaLabel={ariaLabel} formalDisplay={value ?? ''} placeholder={stateLabel} disabled={disabled}
      commit={commit} applyLabel={applyLabel} /></div>}
    {(canonical || stateLabel !== undefined) && <ColorPickerTrigger value={canonical ? value : undefined} stateLabel={stateLabel}
      ariaLabel={t('inspector.fields.colorPicker', { field: ariaLabel })} describedBy={stateLabel ? id : undefined}
      title={stateLabel ? t('inspector.fields.colorPickerTitle', { state: stateLabel }) : undefined}
      disabled={disabled} commit={commit} />}
    {stateLabel && <small id={id} className="color-state-label">{disabled ? stateLabel : t('inspector.fields.colorStateHelp', { state: stateLabel })}</small>}
  </div>
}
