import { useTranslation } from 'react-i18next'
import type { PropertyTransactionStatus } from '../../../core/editor/propertyTransaction'
import { anglesAlmostEqual } from '../../../core/geometry/angle'
import { Slider } from '../../../shared/ui/Slider'
import { NumberField } from './DraftFields'
import { ChoiceGroup } from '../../../shared/ui/ChoiceGroup'
import { formatInspectorNumber, signedDegrees } from './measurement'

const QUARTER_TURNS = ['0', '90', '180', '270'] as const

/** The quarter turns at a click. Of several parts that are turned differently, none is chosen. */
export function QuarterTurns({ rotations, disabled, commit }: {
  rotations: readonly number[]; disabled: boolean; commit: (degrees: number) => PropertyTransactionStatus
}) {
  const { t } = useTranslation()
  const held = rotations.map(rotation => QUARTER_TURNS.find(turn => anglesAlmostEqual(Number(turn), rotation)) ?? 'other')
  return <ChoiceGroup variant="segment" className="inspector-quarter-turns" label={t('inspector.parts.quarterTurns')} hideLabel disabled={disabled}
    value={held[0] === 'other' ? undefined : held[0]} mixed={held} options={QUARTER_TURNS.map(turn => ({ value: turn, label: `${turn}°` }))}
    onChange={turn => commit(Number(turn))} />
}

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
