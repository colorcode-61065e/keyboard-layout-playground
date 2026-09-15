import type { KeyboardLayout, Key, KeyGroup } from '../../../core/model/layout'

export function groupMembershipLabel(group: KeyGroup, groups: readonly KeyGroup[]): string {
  const name = group.name === '' ? '(unnamed)' : group.name
  const duplicateName = groups.filter(candidate => candidate.name === group.name).length > 1
  return duplicateName ? `${name} (${group.id})` : name
}

export function missingGroupMembershipLabel(groupId: string): string {
  return `Missing group (${groupId})`
}

export function membershipGroupSummary(layout: KeyboardLayout,
  keys: readonly Pick<Key, 'groupId'>[]): string {
  const groupIds = [...new Set(keys.map(key => key.groupId))]
  if (groupIds.length > 1) return 'Mixed'
  const groupId = groupIds[0]
  if (groupId === undefined) return 'None'
  const group = layout.groups.find(item => item.id === groupId)
  return group === undefined ? 'Missing group' : group.name === '' ? '(unnamed)' : group.name
}
