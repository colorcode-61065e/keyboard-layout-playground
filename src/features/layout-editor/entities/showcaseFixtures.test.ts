import { describe, expect, it } from 'vitest'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { createBrightGroupCases, createEntityShowcaseCases, createEntityShowcaseLayout,
  createMassEntityShowcaseLayout, createMassMembershipShowcaseLayout } from './showcaseFixtures'
import { GROUP_COLOR_PRESETS } from './tokens'

describe('Phase 11C Showcase fixtures', () => {
  it('contains all Group and Tag Entity edge cases without Semantic Errors', () => {
    const layout = createEntityShowcaseLayout()
    expect(layout.groups.map(group => layout.keys.filter(key => key.groupId === group.id).length).slice(0, 5))
      .toEqual([3, 1, 0, 0, 0])
    expect(layout.groups.filter(group => group.name === 'Twin')).toHaveLength(2)
    expect(layout.groups.some(group => group.name === '')).toBe(true)
    expect(layout.groups.some(group => group.name === 'Left Hand Navigation and Function Cluster')).toBe(true)
    expect(layout.groups.some(group => group.color === 'plum')).toBe(true)
    expect(layout.groups.some(group => group.color === '#123456')).toBe(true)
    expect(layout.tags.map(tag => layout.keys.filter(key => key.tagIds.includes(tag.id)).length)).toEqual([4, 0, 1])
    expect(layout.keys.some(key => key.groupId === 'unknown-group')).toBe(true)
    expect(layout.keys.some(key => key.tagIds.includes('unknown-tag'))).toBe(true)
    expect(layout.keys.some(key => new Set(key.tagIds).size !== key.tagIds.length)).toBe(true)
    expect(validateKeyboardLayout(layout).filter(issue => issue.severity === 'error')).toEqual([])
  })

  it('offers single, same Group, mixed Group, and Selection 0 review states', () => {
    const cases = createEntityShowcaseCases()
    expect(cases.map(item => item.initialSelection?.selectedKeyIds.length ?? 0)).toEqual([1, 1, 1, 1, 3, 3, 0, 1, 0, 3])
    expect(cases.find(item => item.id === 'single-empty-group')?.layout.groups.find(group => group.id === 'group-8')?.name).toBe('')
    expect(cases.find(item => item.id === 'single-duplicate-group-name')?.layout.groups
      .filter(group => group.name === 'Twin').map(group => group.id)).toEqual(['group-6', 'group-7'])
  })

  it('provides 25 ordered Tags with checked, mixed, unchecked, missing and duplicate membership states', () => {
    const layout = createMassMembershipShowcaseLayout()
    expect(layout.tags).toHaveLength(25)
    expect(layout.keys.slice(0, 3).every(key => key.groupId === 'group-8')).toBe(true)
    expect(layout.keys[0].tagIds).toEqual(['tag-1', 'tag-2', 'tag-2', 'unknown-tag'])
    expect(layout.keys[1].tagIds).toEqual(['tag-1', 'tag-3'])
    expect(layout.keys[2].tagIds).toEqual(['tag-1', 'tag-2'])
  })

  it('provides an ordered, searchable-scale 20 Group / 25 Tag fixture with warnings', () => {
    const layout = createMassEntityShowcaseLayout()
    expect(layout.groups).toHaveLength(20)
    expect(layout.tags).toHaveLength(25)
    expect(layout.groups[7]).toMatchObject({ id: 'group-8', name: 'Thumb Cluster' })
    expect(layout.groups[3].color).toBe('invalid-group-color')
    expect(layout.tags[4].color).toBe('invalid-tag-color')
    expect(validateKeyboardLayout(layout).some(issue => issue.path.startsWith('groups['))).toBe(true)
    expect(validateKeyboardLayout(layout).some(issue => issue.path.startsWith('tags['))).toBe(true)
  })

  it('compares all Bright presets with identical Group geometry and two member profiles', () => {
    const cases = createBrightGroupCases()
    expect(cases.map(item => item.layout.groups[0].color)).toEqual(GROUP_COLOR_PRESETS.map(item => item.color))
    expect(cases.every(item => item.layout.keys.length === 2 && item.layout.keys.every(key => key.groupId === 'group-1'))).toBe(true)
    expect(cases.every(item => item.layout.keys.map(key => key.keycapStyle.profile).join(',') === 'DCS,JEWEL')).toBe(true)
  })
})
