import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { KeyboardLayout, Key, KeycapStyle } from '../../../core/model/layout'
import type { ViewportState } from '../../../core/viewport/types'
import type { HoverTarget } from './interactions'

export interface SelectionShowcaseCase {
  id: string
  title: string
  description: string
  layout: KeyboardLayout
  initialState: ViewportState
  initialSelection?: SelectionState
  initialHover?: HoverTarget
}

function makeKey(id: string, x: number, y: number, profile: KeycapStyle['profile'] = 'DSA'): Key {
  const key = createDefaultKey({ id, position: { x, y }, primary: { width: 1, height: 1 }, profile })
  key.legend.text.center = id.replace(/^.*-/, '').toUpperCase()
  return key
}
function base(name: string, keys: Key[]) {
  const layout = createDefaultLayout({ name })
  layout.keys = keys
  return layout
}
const state = (centerWorld: { x: number; y: number }, pixelsPerU = 88): ViewportState => ({ centerWorld, pixelsPerU })

export function createSelectionShowcaseCases(): SelectionShowcaseCase[] {
  const basicLayout = base('Basic states', [makeKey('focus', 0, 0), makeKey('other', 1.35, 0)])
  const basics: SelectionShowcaseCase[] = [
    { id: 'unselected', title: 'Basic · Unselected', description: '同じ focus Key の通常状態。', layout: basicLayout,
      initialState: state({ x: 1.175, y: .5 }) },
    { id: 'hover', title: 'Basic · Hover', description: '未選択 focus Key の hover outline。', layout: basicLayout,
      initialState: state({ x: 1.175, y: .5 }), initialHover: { type: 'key', keyId: 'focus' } },
    { id: 'selected', title: 'Basic · Selected', description: 'focus は Selected、other が Active。', layout: basicLayout,
      initialState: state({ x: 1.175, y: .5 }), initialSelection: { selectedKeyIds: ['focus', 'other'], activeKeyId: 'other' } },
    { id: 'active', title: 'Basic · Active', description: 'focus Key の太い Active outline。', layout: basicLayout,
      initialState: state({ x: 1.175, y: .5 }), initialSelection: { selectedKeyIds: ['focus'], activeKeyId: 'focus' } },
  ]

  const multi = base('Multi selection', [makeKey('multi-a', 0, 0), makeKey('multi-b', 1.2, .2, 'DCS'),
    makeKey('multi-c', 2.4, -.15, 'LAK'), makeKey('multi-d', 3.6, .25, 'LCK')])
  multi.keys = multi.keys.map((key, index) => ({ ...key, rotation: index === 1 ? 12 : index === 2 ? -10 : key.rotation }))

  const rotated = base('Rotated exact hit', [makeKey('rot-a', -.2, .3, 'DCS'), makeKey('rot-b', 1.4, -.1, 'DOYS'),
    makeKey('rot-c', 2.9, .35, 'LCK')])
  rotated.keys = rotated.keys.map((key, index) => ({ ...key, rotation: [15, 45, 90][index] }))

  const iso = makeKey('iso-enter', .6, .15, 'DCS')
  iso.shape.primary = { width: 1.25, height: 2 }
  iso.shape.secondary = { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }
  iso.shape.stepped = false
  const isoLayout = base('ISO Enter', [iso])

  const overlap = base('Overlapping Keys', [makeKey('back', .5, .5, 'DCS'), makeKey('middle', .7, .65, 'DSA'),
    makeKey('front', .9, .8, 'JEWEL')])

  const group = base('Group selection', [makeKey('group-a', .2, .4, 'DCS'), makeKey('group-b', 1.65, .4, 'LAK'),
    makeKey('outside', 3.5, .4, 'FLAT')])
  group.groups = [{ id: 'alpha', name: 'Alpha Group · click name or padding', color: '#6655AA' }]
  group.keys[0].groupId = 'alpha'
  group.keys[1].groupId = 'alpha'
  const hiddenGroup = structuredClone(group)
  hiddenGroup.metadata.name = 'Groups hidden'
  hiddenGroup.editor.showGroups = false

  const negative = base('Negative coordinates', [makeKey('negative-a', -4, -2, 'DSA'), makeKey('negative-b', -2.5, -1.4, 'DOYS')])
  negative.keys[1] = { ...negative.keys[1], rotation: 15 }

  const jewel = base('Group themed JEWEL', [makeKey('theme-standard', .3, .5, 'DCS'), makeKey('theme-jewel', 1.7, .5, 'JEWEL')])
  jewel.groups = [{ id: 'jewel-group', name: 'Themed / JEWEL', color: '#7A3EB1' }]
  jewel.keys.forEach(key => { key.groupId = 'jewel-group' })

  return [...basics,
    { id: 'multi', title: 'Multi Selection · Active + World AABB',
      description: 'Shift clickで追加・解除。2 Key以上では破線のWorld AABBを表示します。', layout: multi,
      initialState: state({ x: 2.25, y: .55 }, 78), initialSelection: { selectedKeyIds: ['multi-a', 'multi-b', 'multi-c'], activeKeyId: 'multi-c' } },
    { id: 'rotation', title: 'Rotation · Exact Shape Hit', description: 'AABB角ではなく、逆変換後のFormal ShapeだけがHitします。', layout: rotated,
      initialState: state({ x: 2, y: .75 }, 76), initialSelection: { selectedKeyIds: ['rot-a', 'rot-b', 'rot-c'], activeKeyId: 'rot-c' } },
    { id: 'iso', title: 'ISO Enter · Compound Shape', description: '上段はSecondaryが左へ張り出し、下段左側のLocal Bounding Box空白はHitしません。', layout: isoLayout,
      initialState: state({ x: 1.1, y: 1.15 }, 100), initialSelection: { selectedKeyIds: ['iso-enter'], activeKeyId: 'iso-enter' } },
    { id: 'overlap', title: 'Overlapping Keys · Frontmost Wins', description: '重なり部分では最後に描画される front Keyが選択されます。', layout: overlap,
      initialState: state({ x: 1.2, y: 1.15 }, 94) },
    { id: 'group', title: 'Group · Key > Group UI', description: 'Key部分はKey単独、Key間・名前・paddingはGroup。Shift Groupはunionです。', layout: group,
      initialState: state({ x: 2.25, y: .8 }, 76) },
    { id: 'group-hidden', title: 'showGroups=false', description: 'Group decorationもGroup Hit Targetもなく、Key Hitだけが残ります。', layout: hiddenGroup,
      initialState: state({ x: 2.25, y: .8 }, 76) },
    { id: 'zoom-pan', title: 'Zoom / Pan後 Hit Test', description: 'Zoom・wheel・pan後も共通CTM入口から同じWorld Keyへ当たります。', layout: multi,
      initialState: state({ x: 4.2, y: -1.2 }, 128) },
    { id: 'negative', title: 'Negative World Coordinates', description: '負座標・回転Keyでもhover / click / multi-selectが成立します。', layout: negative,
      initialState: state({ x: -2.5, y: -1 }, 84) },
    { id: 'themed-jewel', title: 'Group themed + JEWEL', description: 'surface色を変えずEditor outlineだけを最前面へ重ねます。', layout: jewel,
      initialState: state({ x: 1.5, y: .95 }, 88), initialSelection: { selectedKeyIds: ['theme-standard', 'theme-jewel'], activeKeyId: 'theme-jewel' } },
  ]
}
