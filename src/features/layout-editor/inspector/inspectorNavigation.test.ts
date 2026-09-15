import { describe, expect, it } from 'vitest'
import { createDefaultGroup, createDefaultKey, createDefaultLayout, createDefaultTag } from '../../../core/model/defaults'
import { discardNavigationBlur, inspectorSectionIssues, selectionContext, selectionSectionSummary } from './inspectorNavigation'

describe('Inspector Editor-only navigation metadata', () => {
  it('resets only when Selection context changes, not when the same Key Formal value changes', () => {
    const selection = { selectedKeyIds: ['key-1'], activeKeyId: 'key-1' }
    expect(selectionContext(selection)).toBe(selectionContext({ ...selection }))
    expect(selectionContext(selection)).not.toBe(selectionContext({ selectedKeyIds: ['key-2'], activeKeyId: 'key-2' }))
  })

  it('discards navigation blur for pointer or keyboard targets', () => {
    expect(discardNavigationBlur(true, false)).toBe(true)
    expect(discardNavigationBlur(false, true)).toBe(true)
    expect(discardNavigationBlur(false, false)).toBe(false)
  })

  it('derives every Overview summary without writing to the Formal Model', () => {
    const layout = createDefaultLayout({ name: 'Overview' })
    let key = createDefaultKey({ id: 'key-1', position: { x: 0, y: 0 }, primary: { width: 1.25, height: 1 } })
    key = { ...key, rotation: 30 }
    key.keycapStyle = { profile: 'DCS', profileRow: 1, color: '#FFFFFF' }
    key.switchMount = 'mx'
    key.legend.text = { center: 'A', 'front-left': 'Fn' }
    key.groupId = 'group-1'
    key.tagIds = ['tag-1', 'tag-2']
    layout.keys = [key]
    layout.groups = [createDefaultGroup('group-1', 'Left')]
    layout.tags = [createDefaultTag('tag-1', 'One'), createDefaultTag('tag-2', 'Two')]
    const selection = { selectedKeyIds: ['key-1'], activeKeyId: 'key-1' }
    expect(['geometry', 'rotation', 'style', 'switch', 'legend', 'membership'].map(section =>
      selectionSectionSummary(layout, selection, section as Parameters<typeof selectionSectionSummary>[2])))
      .toEqual(['1.25 × 1u', '30°', 'DCS / R1', 'MX', '2 positions', 'Left / 2 tags'])
    expect(key.shape.primary.width).toBe(1.25)
  })

  it('maps existing Semantic Issues to sections without creating validation rules', () => {
    const issues = [
      { severity: 'warning', code: 'color.non_canonical', path: 'keys[0].keycapStyle.color', message: 'color', entityId: 'key-1' },
      { severity: 'warning', code: 'switch.incompatible_width', path: 'keys[0].switchMount', message: 'switch', entityId: 'key-1' },
      { severity: 'warning', code: 'reference.missing_group', path: 'keys[0].groupId', message: 'group', entityId: 'key-1' },
    ] as const
    expect(inspectorSectionIssues(issues, 'style')).toHaveLength(1)
    expect(inspectorSectionIssues(issues, 'switch')).toHaveLength(1)
    expect(inspectorSectionIssues(issues, 'membership')).toHaveLength(1)
  })

  it('uses Group names in Overview summaries and reserves ID detail for missing references', () => {
    const layout = createDefaultLayout({ name: 'Membership summary' })
    const key = createDefaultKey({ id: 'key-1', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })
    layout.keys = [key]
    layout.groups = [createDefaultGroup('group-1', 'Left Hand'), createDefaultGroup('group-empty', '')]
    const selection = { selectedKeyIds: ['key-1'], activeKeyId: 'key-1' }
    key.groupId = 'group-1'
    expect(selectionSectionSummary(layout, selection, 'membership')).toBe('Left Hand / 0 tags')
    key.groupId = 'group-empty'
    expect(selectionSectionSummary(layout, selection, 'membership')).toBe('(unnamed) / 0 tags')
    key.groupId = 'unknown-group'
    expect(selectionSectionSummary(layout, selection, 'membership')).toBe('Missing group / 0 tags')
    key.groupId = undefined
    expect(selectionSectionSummary(layout, selection, 'membership')).toBe('None / 0 tags')
  })
})
