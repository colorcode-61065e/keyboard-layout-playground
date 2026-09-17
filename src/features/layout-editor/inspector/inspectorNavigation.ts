import { bulkColorKind, bulkGeometryValue, bulkLabel, bulkValue } from './bulkProperties'
import type { KeyboardLayout } from '../../../core/model/layout'
import { LEGEND_POSITIONS } from '../../../core/model/layout'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { ValidationIssue } from '../../../core/validation/layout'
import { formatInspectorNumber, formatMeasurement } from './measurement'
import { membershipGroupSummary } from '../entities/membershipPresentation'

export type InspectorTab = 'selection' | 'entities' | 'settings'
export type SelectionInspectorView = 'overview' | 'geometry' | 'rotation' | 'style' | 'switch' | 'legend' | 'membership'
export type InspectorSection = Exclude<SelectionInspectorView, 'overview'>
export const INSPECTOR_SECTIONS: readonly InspectorSection[] = ['geometry', 'rotation', 'style', 'switch', 'legend', 'membership']

/** Context identity excludes Formal values, so a same-Key commit keeps its detail open. */
export function selectionContext(selection: SelectionState): string {
  return JSON.stringify([selection.selectedKeyIds, selection.activeKeyId])
}

export function inspectorSectionIssues(issues: readonly ValidationIssue[], section: InspectorSection) {
  return issues.filter(issue => {
    if (section === 'geometry') return issue.path.includes('.position') || issue.path.includes('.shape')
    if (section === 'rotation') return issue.path.endsWith('.rotation')
    if (section === 'style') return issue.path.includes('.keycapStyle')
    if (section === 'switch') return issue.path.endsWith('.switchMount')
    if (section === 'legend') return issue.path.includes('.legend.')
    return issue.path.endsWith('.groupId') || issue.path.includes('.tagIds[')
  })
}

export function selectionSectionSummary(layout: KeyboardLayout, selection: SelectionState, section: InspectorSection): string {
  const selected = new Set(selection.selectedKeyIds)
  const keys = layout.keys.filter(key => selected.has(key.id))
  const key = keys.length === 1 ? keys[0] : undefined
  if (section === 'membership') {
    const group = membershipGroupSummary(layout, keys)
    const tags = new Set(keys.flatMap(item => item.tagIds)).size
    return `${group} / ${tags} ${tags === 1 ? 'tag' : 'tags'}`
  }
  if (!key) {
    if (section === 'geometry') return 'Width ' + bulkLabel(bulkGeometryValue(keys, 'width'), value => formatMeasurement(value, layout.editor.measurementUnit) + layout.editor.measurementUnit)
      + ' · Height ' + bulkLabel(bulkGeometryValue(keys, 'height'), value => formatMeasurement(value, layout.editor.measurementUnit) + layout.editor.measurementUnit)
    if (section === 'style') {
      const kind = bulkColorKind(keys)
      const color = kind === 'mixed' ? 'Color Not applicable' : kind === 'standard'
        ? 'Color ' + bulkLabel(bulkValue(keys.map(item => item.keycapStyle.color)))
        : 'Base Color ' + bulkLabel(bulkValue(keys.map(item => item.keycapStyle.baseColor)))
          + ' · Stone Color ' + bulkLabel(bulkValue(keys.map(item => item.keycapStyle.stoneColor)))
      return 'Profile ' + bulkLabel(bulkValue(keys.map(item => item.keycapStyle.profile))) + ' · ' + color
    }
    if (section === 'switch') return 'Switch Mount ' + bulkLabel(bulkValue(keys.map(item => item.switchMount)))
    if (section === 'legend') return 'Default Size ' + bulkLabel(bulkValue(keys.map(item => item.legend.defaultSize)))
      + ' · Default Color ' + bulkLabel(bulkValue(keys.map(item => item.legend.defaultColor)))
    return ''
  }
  if (section === 'geometry') return `${formatMeasurement(key.shape.primary.width, layout.editor.measurementUnit)} × ${formatMeasurement(key.shape.primary.height, layout.editor.measurementUnit)}${layout.editor.measurementUnit}`
  if (section === 'rotation') return `${formatInspectorNumber(key.rotation)}°`
  if (section === 'style') return `${key.keycapStyle.profile}${key.keycapStyle.profileRow === undefined ? '' : ` / R${key.keycapStyle.profileRow}`}`
  if (section === 'switch') return key.switchMount === undefined ? 'Unspecified'
    : ({ mx: 'MX', 'choc-v1': 'Choc v1', 'choc-v2': 'Choc v2', alps: 'ALPS', other: 'Other' })[key.switchMount]
  const positions = LEGEND_POSITIONS.filter(position => key.legend.text[position] !== undefined
    || key.legend.colors[position] !== undefined || key.legend.sizes[position] !== undefined).length
  return `${positions} ${positions === 1 ? 'position' : 'positions'}`
}

/** A navigation target suppresses child blur handlers before the old detail unmounts. */
export function discardNavigationBlur(navigating: boolean, navigationTarget: boolean): boolean {
  return navigating || navigationTarget
}
