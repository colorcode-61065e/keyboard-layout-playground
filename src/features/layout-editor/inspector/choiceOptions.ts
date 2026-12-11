import type { TFunction } from 'i18next'
import type { LegendPosition, SwitchMount } from '../../../core/model/layout'
import { FRONT_LEGEND_POSITIONS, TOP_LEGEND_POSITIONS } from './legendEditorState'
import type { Choice, ChoiceSection } from '../../../shared/ui/ChoiceGroup'

/** An unset value, as a choice: radio buttons need a string for it. */
export const UNSET = 'unset'

const SWITCH_MOUNTS: readonly (SwitchMount | typeof UNSET)[] = [UNSET, 'mx', 'choc-v1', 'choc-v2', 'alps', 'other']

/** The switch types, three to a row: Unspecified, MX, Choc v1 / Choc v2, ALPS, Other. */
export function switchMountChoices(t: TFunction): Choice<SwitchMount | typeof UNSET>[] {
  return SWITCH_MOUNTS.map(value => ({ value, label: value === UNSET ? t('inspector.fields.unspecified')
    : value === 'mx' ? 'MX' : value === 'choc-v1' ? 'Choc v1' : value === 'choc-v2' ? 'Choc v2' : value === 'alps' ? 'ALPS'
      : t('inspector.fields.other') }))
}

const POSITION_KEYS: Record<LegendPosition, string> = {
  'top-left': 'topLeft', 'top-center': 'topCenter', 'top-right': 'topRight', 'center-left': 'centerLeft', center: 'center',
  'center-right': 'centerRight', 'bottom-left': 'bottomLeft', 'bottom-center': 'bottomCenter', 'bottom-right': 'bottomRight',
  'front-left': 'frontLeft', 'front-center': 'frontCenter', 'front-right': 'frontRight',
}

export const legendPositionLabel = (position: LegendPosition, t: TFunction) => t(`inspector.legend.positions.${POSITION_KEYS[position]}`)

/** Legend positions as the single-Key picker lays them out: the top 3 × 3, then the front row. */
export function legendPositionSections(t: TFunction): ChoiceSection<LegendPosition>[] {
  const choice = (position: LegendPosition): Choice<LegendPosition> => ({ value: position,
    label: position.split('-').map(word => word[0].toUpperCase()).join(''), ariaLabel: legendPositionLabel(position, t) })
  return [{ options: TOP_LEGEND_POSITIONS.map(choice) }, { label: t('inspector.legend.front'), options: FRONT_LEGEND_POSITIONS.map(choice) }]
}
