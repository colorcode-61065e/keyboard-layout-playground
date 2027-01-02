import { useTranslation } from 'react-i18next'
import type { PropertyTransactionStatus } from '../../../core/editor/propertyTransaction'
import { Slider } from '../../../shared/ui/Slider'
import { NumberField } from './DraftFields'
import { formatInspectorNumber, signedDegrees } from './measurement'

/** A slider from -180° to 180° in 1° steps, coloured from 0°, beside a field that also takes decimals. */
export function RotationField({ rotation, disabled, commit, preview }: {
  rotation: number; disabled: boolean
  commit: (degrees: number) => PropertyTransactionStatus
  preview: (degrees: number | undefined) => void
}) {
  const { t } = useTranslation()
  const shown = signedDegrees(rotation)
  const label = t('inspector.fields.rotationAbsolute')
  return <div className="inspector-rotation-field">
    <div className="inspector-rotation-slider">
      <Slider label={label} min={-180} max={180} step={1} value={shown} origin={0} disabled={disabled}
        valueText={value => `${formatInspectorNumber(value ?? shown)}°`}
        onInput={preview} onCancel={() => preview(undefined)} onCommit={commit} />
      <div className="inspector-slider-scale" aria-hidden="true"><span>-180°</span><span>0°</span><span>180°</span></div>
    </div>
    <NumberField label={label} value={shown} disabled={disabled} onCommit={commit} />
  </div>
}
