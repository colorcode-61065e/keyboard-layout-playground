import type { KeyboardLayout, Key, KeyGroup } from '../../../core/model/layout'

export interface MembershipPresentationLabels {
  readonly unnamed: string
  readonly mixed: string
  readonly none: string
  readonly missingGroup: string
}
const defaultLabels: MembershipPresentationLabels = { unnamed: '(unnamed)', mixed: 'Mixed', none: 'None', missingGroup: 'Missing group' }

export function groupMembershipLabel(group: KeyGroup, groups: readonly KeyGroup[], labels = defaultLabels): string {
  const name = group.name === '' ? labels.unnamed : group.name
  const duplicateName = groups.filter(candidate => candidate.name === group.name).length > 1
  return duplicateName ? `${name} (${group.id})` : name
}

export function missingGroupMembershipLabel(groupId: string, label = 'Missing group'): string {
  return `${label} (${groupId})`
}

export function membershipGroupSummary(layout: KeyboardLayout,
  keys: readonly Pick<Key, 'groupId'>[], labels = defaultLabels): string {
  const groupIds = [...new Set(keys.map(key => key.groupId))]
  if (groupIds.length > 1) return labels.mixed
  const groupId = groupIds[0]
  if (groupId === undefined) return labels.none
  const group = layout.groups.find(item => item.id === groupId)
  return group === undefined ? labels.missingGroup : group.name === '' ? labels.unnamed : group.name
}
