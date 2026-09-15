import type { SelectionState } from '../../../core/editor/selectionState'
import { createDefaultGroup, createDefaultLayout, createDefaultTag } from '../../../core/model/defaults'
import type { KeyboardLayout } from '../../../core/model/layout'
import type { ViewportState } from '../../../core/viewport/types'
import { createShowcaseKey } from '../showcaseKeyFixtures'
import { GROUP_COLOR_PRESETS } from './tokens'

export interface EntityShowcaseCase {
  readonly id: string
  readonly title: string
  readonly description: string
  readonly layout: KeyboardLayout
  readonly initialState: ViewportState
  readonly initialSelection?: SelectionState
}

export function createEntityShowcaseLayout(): KeyboardLayout {
  const layout = createDefaultLayout({ name: 'Group and Tag Entity Manager' })
  layout.editor.snapMode = 'free'
  layout.groups = [
    { ...createDefaultGroup('group-1', 'Group A'), color: '#6D5D87' },
    { ...createDefaultGroup('group-2', 'Group B'), color: '#466B8C' },
    createDefaultGroup('group-3', 'Group C · empty'),
    { ...createDefaultGroup('group-4', 'Group D · invalid'), color: 'plum' },
    { ...createDefaultGroup('group-5', 'Group E · custom'), color: '#123456' },
    { ...createDefaultGroup('group-6', 'Twin'), color: '#2F6F6D' },
    { ...createDefaultGroup('group-7', 'Twin'), color: '#8C4F5F' },
    createDefaultGroup('group-8', ''),
    createDefaultGroup('group-9', 'Left Hand Navigation and Function Cluster'),
  ]
  layout.tags = [
    { ...createDefaultTag('tag-1', 'Tag A · several'), color: '#8A623A' },
    createDefaultTag('tag-2', 'Tag B · empty'),
    { ...createDefaultTag('tag-3', 'Tag C · invalid'), color: 'cyan' },
  ]
  layout.keys = [
    createShowcaseKey('key-a1', -2.4, 0, 'DCS'), createShowcaseKey('key-a2', -1.2, 0, 'DCS'),
    createShowcaseKey('key-a3', 0, 0, 'JEWEL'), createShowcaseKey('key-b1', 1.5, 0, 'DSA'),
    createShowcaseKey('key-missing', -1.8, 1.45, 'LAK'), createShowcaseKey('key-duplicate', -.35, 1.45, 'FLAT'),
  ]
  layout.keys.slice(0, 3).forEach(key => { key.groupId = 'group-1' })
  layout.keys[3].groupId = 'group-2'
  layout.keys[4].groupId = 'unknown-group'
  layout.keys[0].tagIds = ['tag-1', 'tag-3']
  layout.keys[1].tagIds = ['tag-1']
  layout.keys[2].tagIds = ['tag-1']
  layout.keys[3].tagIds = []
  layout.keys[4].tagIds = ['unknown-tag']
  layout.keys[5].tagIds = ['tag-1', 'tag-1']
  layout.kleRoundTrip = { originalRows: [['A1', 'A2', 'A3', 'B1'], ['Missing', 'Duplicate']] }
  layout.keys.forEach(key => { key.kleRoundTrip = { originalPosition: { ...key.position },
    originalRotation: { x: 0, y: 0, angle: key.rotation } } })
  return layout
}

export function createMassEntityShowcaseLayout(): KeyboardLayout {
  const layout = createEntityShowcaseLayout()
  layout.metadata.name = 'Large Entity List'
  layout.groups = Array.from({ length: 20 }, (_, index) => ({
    ...createDefaultGroup(`group-${index + 1}`, index === 7 ? 'Thumb Cluster' : `Group ${String(index + 1).padStart(2, '0')}`),
    color: index === 3 ? 'invalid-group-color' : GROUP_COLOR_PRESETS[index % GROUP_COLOR_PRESETS.length].color,
  }))
  layout.tags = Array.from({ length: 25 }, (_, index) => ({
    ...createDefaultTag(`tag-${index + 1}`, index === 11 ? 'Thumb Reach' : `Tag ${String(index + 1).padStart(2, '0')}`),
    color: index === 4 ? 'invalid-tag-color' : '#FFFFFF',
  }))
  layout.keys.forEach((key, index) => {
    key.groupId = layout.groups[index % layout.groups.length].id
    key.tagIds = [layout.tags[index % layout.tags.length].id]
  })
  return layout
}

export function createMassMembershipShowcaseLayout(): KeyboardLayout {
  const layout = createMassEntityShowcaseLayout()
  layout.metadata.name = 'Large Tag Membership'
  layout.keys.slice(0, 3).forEach(key => { key.groupId = 'group-8' })
  layout.keys[0].tagIds = ['tag-1', 'tag-2', 'tag-2', 'unknown-tag']
  layout.keys[1].tagIds = ['tag-1', 'tag-3']
  layout.keys[2].tagIds = ['tag-1', 'tag-2']
  return layout
}

const selected = (...selectedKeyIds: string[]): SelectionState => ({ selectedKeyIds, activeKeyId: selectedKeyIds[0] })
const view: ViewportState = { centerWorld: { x: 0, y: 1.2 }, pixelsPerU: 76 }

export function createEntityShowcaseCases(): EntityShowcaseCase[] {
  const layout = createEntityShowcaseLayout()
  const emptyNameLayout = createEntityShowcaseLayout()
  emptyNameLayout.keys[5].groupId = 'group-8'
  const noneLayout = createEntityShowcaseLayout()
  const duplicateNameLayout = createEntityShowcaseLayout()
  duplicateNameLayout.keys[5].groupId = 'group-6'
  const warningLayout = createEntityShowcaseLayout()
  warningLayout.keys[4].shape.primary.width = .89
  warningLayout.keys[4].switchMount = 'mx'
  warningLayout.keys[4].keycapStyle = { profile: 'DSA', profileRow: 4, color: 'invalid-color' }
  return [
    { id: 'single-dangling', title: 'Single selection · dangling references',
      description: 'Selection OverviewからGeometry、Style、Legend、Membershipへ移動し、Backで概要に戻ります。Missing参照は明示操作だけで修正します。',
      layout, initialState: view, initialSelection: selected('key-missing') },
    { id: 'single-empty-group', title: 'Membership · unnamed Group',
      description: '空のFormal nameはMembership上で(unnamed)と表示し、内部IDは通常表示しません。',
      layout: emptyNameLayout, initialState: view, initialSelection: selected('key-duplicate') },
    { id: 'single-no-group', title: 'Membership · None',
      description: 'Group未所属のKeyはMembership上でNoneと表示します。',
      layout: noneLayout, initialState: view, initialSelection: selected('key-duplicate') },
    { id: 'single-duplicate-group-name', title: 'Membership · duplicate Group names',
      description: '完全一致するTwinだけをTwin (group-6)／Twin (group-7)としてpicker内で区別し、IDをvalueとしてcommitします。',
      layout: duplicateNameLayout, initialState: view, initialSelection: selected('key-duplicate') },
    { id: 'multi-same', title: 'Multi-selection · same Group / mixed Tags',
      description: 'Group Aの3 Keyを一括編集。Tag Aはchecked、Tag Cはmixedです。Group selectedと置換も確認できます。',
      layout, initialState: view, initialSelection: selected('key-a1', 'key-a2', 'key-a3') },
    { id: 'multi-mixed', title: 'Multi-selection · Mixed Group / duplicate Tag',
      description: '異なるGroupと未所属をMixed表示。duplicate TagはOFFで全occurrenceを削除します。',
      layout, initialState: view, initialSelection: selected('key-a1', 'key-b1', 'key-duplicate') },
    { id: 'no-selection', title: 'Layout Entities · no Selection required',
      description: 'Selection 0でもGroup / Tagの作成・編集・削除ができます。Membershipだけが選択に依存します。',
      layout, initialState: view },
    { id: 'warning-overview', title: 'Selection Overview · warning discovery',
      description: 'Styleのinvalid color／Profile Row、Switchのsub-1u、Membershipのdangling参照を、Detailを開かず発見できます。',
      layout: warningLayout, initialState: view, initialSelection: selected('key-missing') },
    { id: 'large-entity-list', title: 'Entities · 20 Groups / 25 Tags',
      description: 'Entities OverviewからListへ入り、独立scroll、name／ID検索、row warning、Detail navigationを確認します。',
      layout: createMassEntityShowcaseLayout(), initialState: view },
    { id: 'large-membership', title: 'Membership · 25 Tags / bounded scroll',
      description: 'Name主体のGroup表示と、checked／mixed／unchecked、Missing、duplicateを同じ内部scroll領域で確認します。',
      layout: createMassMembershipShowcaseLayout(), initialState: view,
      initialSelection: selected('key-a1', 'key-a2', 'key-a3') },
  ]
}

/** Identical geometry, background and opacity; only Group preset metadata varies. */
export function createBrightGroupCases(): EntityShowcaseCase[] {
  return GROUP_COLOR_PRESETS.map(preset => {
    const layout = createDefaultLayout({ name: preset.name })
    layout.groups = [{ ...createDefaultGroup('group-1', preset.name), color: preset.color }]
    layout.keys = [createShowcaseKey('bright-dcs', -.65, 0, 'DCS'), createShowcaseKey('bright-jewel', .65, 0, 'JEWEL')]
    layout.keys.forEach(key => { key.groupId = 'group-1' })
    layout.keys[0].legend.text.center = 'DCS'
    layout.keys[1].legend.text.center = 'JEWEL'
    return { id: preset.id, title: preset.name, description: preset.color, layout,
      initialState: { centerWorld: { x: .5, y: .5 }, pixelsPerU: 70 } }
  })
}

export function createFormalLegendReturnLayout(): KeyboardLayout {
  const layout = createDefaultLayout({ name: 'Formal Legend return' })
  layout.groups = [{ ...createDefaultGroup('group-1', 'Yellow'), color: '#EAB308' }]
  const key = createShowcaseKey('formal-legend', 0, 0, 'DCS')
  key.groupId = 'group-1'
  key.legend.text.center = 'Formal red'
  key.legend.text['top-left'] = 'Blue override'
  key.legend.defaultColor = '#C02F40'
  key.legend.colors['top-left'] = '#2F5EC0'
  layout.keys = [key]
  return layout
}
