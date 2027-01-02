import { bulkColorKind, bulkGeometryValue, bulkValue } from './bulkProperties'
import type { BulkValue } from './bulkProperties'
import type { KeyboardLayout } from '../../../core/model/layout'
import { layoutItems } from '../../../core/model/items'
import { LEGEND_POSITIONS } from '../../../core/model/layout'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { ValidationIssue } from '../../../core/validation/layout'
import { formatInspectorNumber, formatMeasurement } from './measurement'
import { membershipGroupSummary } from '../entities/membershipPresentation'

export type InspectorTab = 'selection' | 'entities' | 'settings'
export type SelectionInspectorView = 'overview' | 'geometry' | 'rotation' | 'style' | 'switch' | 'legend' | 'membership'
export type InspectorSection = Exclude<SelectionInspectorView, 'overview'>
export const INSPECTOR_SECTIONS: readonly InspectorSection[] = ['geometry', 'rotation', 'style', 'switch', 'legend', 'membership']

export interface SelectionSummaryLabels {
  readonly mixed: string; readonly unset: string; readonly notApplicable: string
  readonly unnamed: string; readonly none: string; readonly missingGroup: string
  readonly width: string; readonly height: string; readonly profile: string; readonly color: string
  readonly baseColor: string; readonly stoneColor: string; readonly switchMount: string
  readonly defaultSize: string; readonly defaultColor: string; readonly unspecified: string; readonly other: string
  readonly tagCount: (group: string, count: number) => string
  readonly positionCount: (count: number) => string
  /** For a part with a push switch. */
  readonly push: string
}
const defaultSummaryLabels: SelectionSummaryLabels = {
  mixed: 'Mixed', unset: 'Unset', notApplicable: 'Not applicable', unnamed: '(unnamed)', none: 'None', missingGroup: 'Missing group',
  width: 'Width', height: 'Height', profile: 'Profile', color: 'Color', baseColor: 'Base Color', stoneColor: 'Stone Color',
  switchMount: 'Switch Mount', defaultSize: 'Default Size', defaultColor: 'Default Color', unspecified: 'Unspecified', other: 'Other',
  tagCount: (group, count) => `${group} / ${count} ${count === 1 ? 'tag' : 'tags'}`,
  positionCount: count => `${count} ${count === 1 ? 'position' : 'positions'}`,
  push: 'Push switch',
}

function labelBulk<T>(value: BulkValue<T>, labels: SelectionSummaryLabels,
  format: (item: T) => string = String): string {
  return value.kind === 'same' ? format(value.value) : value.kind === 'mixed' ? labels.mixed
    : value.kind === 'unset' ? labels.unset : labels.notApplicable
}

/** Context identity excludes Formal values, so a same-Key commit keeps its detail open. */
export function selectionContext(selection: SelectionState): string {
  return JSON.stringify([selection.selectedKeyIds, selection.activeKeyId])
}

export function inspectorSectionIssues(issues: readonly ValidationIssue[], section: InspectorSection) {
  return issues.filter(issue => {
    if (section === 'geometry') return issue.path.includes('.position') || issue.path.includes('.shape') || issue.path.includes('.circle')
    if (section === 'rotation') return issue.path.endsWith('.rotation')
    if (section === 'style') return issue.path.includes('.keycapStyle') || issue.path.startsWith('parts[') && /\.(color|baseColor)$/.test(issue.path)
    if (section === 'switch') return issue.path.endsWith('.switchMount')
    if (section === 'legend') return issue.path.includes('.legend.')
    return issue.path.endsWith('.groupId') || issue.path.includes('.tagIds[')
  })
}

export function selectionSectionSummary(layout: KeyboardLayout, selection: SelectionState, section: InspectorSection,
  labels = defaultSummaryLabels): string {
  const selected = new Set(selection.selectedKeyIds)
  const keys = layout.keys.filter(key => selected.has(key.id))
  const key = keys.length === 1 ? keys[0] : undefined
  if (section === 'membership') {
    const items = layoutItems(layout).filter(item => selected.has(item.id))
    const group = membershipGroupSummary(layout, items, labels)
    const tags = new Set(items.flatMap(item => item.tagIds)).size
    return labels.tagCount(group, tags)
  }
  const parts = layout.parts.filter(part => selected.has(part.id))
  if (parts.length > 0) {
    const unit = layout.editor.measurementUnit, size = (value: number) => formatMeasurement(value, unit)
    const round = parts.filter(part => part.kind !== 'board')
    if (section === 'rotation') return labelBulk(bulkValue(parts.map(part => part.rotation)), labels, value => `${formatInspectorNumber(value)}°`)
    if (section === 'style') return labelBulk(bulkValue(round.map(part => part.color)), labels)
      + (parts.every(part => part.kind === 'encoder' && part.push) ? ' · ' + labels.push : '')
    // Boards are always measured in mm.
    if (round.length === 0) return labelBulk(bulkValue(parts.map(({ shape: { primary } }) => `${formatMeasurement(primary.width, 'mm')} × ${formatMeasurement(primary.height, 'mm')}mm`)), labels)
    return '⌀' + labelBulk(bulkValue(round.map(part => part.circle.diameter)), labels, value => formatMeasurement(value, 'mm') + 'mm') + ' · '
      + labelBulk(bulkValue(parts.map(part => `${size(part.shape.primary.width)} × ${size(part.shape.primary.height)}${unit}`)), labels)
  }
  if (!key) {
    if (section === 'geometry') return labels.width + ' ' + labelBulk(bulkGeometryValue(keys, 'width'), labels, value => formatMeasurement(value, layout.editor.measurementUnit) + layout.editor.measurementUnit)
      + ' · ' + labels.height + ' ' + labelBulk(bulkGeometryValue(keys, 'height'), labels, value => formatMeasurement(value, layout.editor.measurementUnit) + layout.editor.measurementUnit)
    if (section === 'style') {
      const kind = bulkColorKind(keys)
      const color = kind === 'mixed' ? labels.color + ' ' + labels.notApplicable : kind === 'standard'
        ? labels.color + ' ' + labelBulk(bulkValue(keys.map(item => item.keycapStyle.color)), labels)
        : labels.baseColor + ' ' + labelBulk(bulkValue(keys.map(item => item.keycapStyle.baseColor)), labels)
          + ' · ' + labels.stoneColor + ' ' + labelBulk(bulkValue(keys.map(item => item.keycapStyle.stoneColor)), labels)
      return labels.profile + ' ' + labelBulk(bulkValue(keys.map(item => item.keycapStyle.profile)), labels) + ' · ' + color
    }
    // The heading already says Switch: the value alone, as for one key.
    if (section === 'switch') return labelBulk(bulkValue(keys.map(item => item.switchMount)), labels, mount => mount === undefined ? labels.unspecified
      : ({ mx: 'MX', 'choc-v1': 'Choc v1', 'choc-v2': 'Choc v2', alps: 'ALPS', other: labels.other })[mount])
    if (section === 'legend') return labels.defaultSize + ' ' + labelBulk(bulkValue(keys.map(item => item.legend.defaultSize)), labels)
      + ' · ' + labels.defaultColor + ' ' + labelBulk(bulkValue(keys.map(item => item.legend.defaultColor)), labels)
    return ''
  }
  if (section === 'geometry') return `${formatMeasurement(key.shape.primary.width, layout.editor.measurementUnit)} × ${formatMeasurement(key.shape.primary.height, layout.editor.measurementUnit)}${layout.editor.measurementUnit}`
  if (section === 'rotation') return `${formatInspectorNumber(key.rotation)}°`
  if (section === 'style') return `${key.keycapStyle.profile}${key.keycapStyle.profileRow === undefined ? '' : ` / R${key.keycapStyle.profileRow}`}`
  if (section === 'switch') return key.switchMount === undefined ? labels.unspecified
    : ({ mx: 'MX', 'choc-v1': 'Choc v1', 'choc-v2': 'Choc v2', alps: 'ALPS', other: labels.other })[key.switchMount]
  const positions = LEGEND_POSITIONS.filter(position => key.legend.text[position] !== undefined
    || key.legend.colors[position] !== undefined || key.legend.sizes[position] !== undefined).length
  return labels.positionCount(positions)
}

/** A navigation target suppresses child blur handlers before the old detail unmounts. */
export function discardNavigationBlur(navigating: boolean, navigationTarget: boolean): boolean {
  return navigating || navigationTarget
}
