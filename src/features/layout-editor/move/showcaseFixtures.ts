import type { SelectionState } from '../../../core/editor/selectionState'
import { createDefaultLayout } from '../../../core/model/defaults'
import type { KeyboardLayout, Key, SnapMode } from '../../../core/model/layout'
import { mmToU } from '../../../core/units/measurement'
import type { ViewportState } from '../../../core/viewport/types'
import { createShowcaseIsoEnter, createShowcaseKey } from '../showcaseKeyFixtures'

export interface MoveShowcaseCase {
  id: string
  title: string
  description: string
  layout: KeyboardLayout
  initialState: ViewportState
  initialSelection?: SelectionState
}

const view = (centerWorld: { x: number; y: number }, pixelsPerU = 76): ViewportState => ({ centerWorld, pixelsPerU })
function layoutOf(name: string, keys: Key[], snapMode: SnapMode = 'free', gridSpacing = { x: .25, y: .25 }) {
  const layout = createDefaultLayout({ name })
  layout.keys = keys
  layout.editor.snapMode = snapMode
  layout.editor.gridSpacing = gridSpacing
  return layout
}
function trio(name: string, snapMode: SnapMode = 'free', gridSpacing = { x: .25, y: .25 }) {
  return layoutOf(name, [createShowcaseKey('A', -.2, .2, 'DCS'), createShowcaseKey('B', 1.15, .4, 'DSA'),
    createShowcaseKey('C', 2.55, .05, 'LAK')], snapMode, gridSpacing)
}
const abc: SelectionState = { selectedKeyIds: ['A', 'B', 'C'], activeKeyId: 'C' }

export function createMoveShowcaseCases(): MoveShowcaseCase[] {
  const group = layoutOf('Group move', [createShowcaseKey('group-a', .2, .5, 'DCS'),
    createShowcaseKey('group-b', 1.65, .5, 'JEWEL'), createShowcaseKey('outside', 3.6, .5, 'FLAT')])
  group.groups = [{ id: 'moving-group', name: 'Drag this Group decoration', color: '#6655AA' }]
  group.keys[0].groupId = group.keys[1].groupId = 'moving-group'

  const rotated = layoutOf('Rotated move', [createShowcaseKey('rot-15', -.2, .6, 'DCS'),
    createShowcaseKey('rot-45', 1.7, .25, 'DOYS')])
  rotated.keys = rotated.keys.map((key, index) => ({ ...key, rotation: index === 0 ? 15 : 45 }))

  const iso = { ...createShowcaseIsoEnter('iso-enter', .6, .2), rotation: 15 }
  const isoLayout = layoutOf('ISO Enter move', [iso])

  const negative = layoutOf('Negative coordinates', [createShowcaseKey('negative-a', -4, -2, 'DCS'),
    createShowcaseKey('negative-b', -2.4, -1.4, 'LCK')])
  negative.keys[1] = { ...negative.keys[1], rotation: -15 }

  return [
    { id: 'multi-click', title: 'Click intent · A B C → B only',
      description: 'A/B/C選択中。Bを4px未満でclickするとpointerupでB単独へ縮みます。', layout: trio('Multi click'),
      initialState: view({ x: 1.7, y: .75 }, 88), initialSelection: abc },
    { id: 'multi-drag', title: 'Drag intent · B anchors A B C',
      description: '同じ初期状態でBを4px以上dragすると、A/B/Cの相対位置を保って全体が動きます。', layout: trio('Multi drag'),
      initialState: view({ x: 1.7, y: .75 }, 88), initialSelection: abc },
    { id: 'free', title: 'Snap · free', description: 'raw World deltaを丸めず適用します。', layout: trio('Free', 'free'),
      initialState: view({ x: 1.7, y: .75 }, 88), initialSelection: { selectedKeyIds: ['B'], activeKeyId: 'B' } },
    { id: 'grid-025', title: 'Snap · grid · 0.25u', description: 'Anchor Keyの4つの角のうち、いちばん近いものを0.25uのGridへSnapします。',
      layout: trio('Grid 0.25', 'grid'), initialState: view({ x: 1.7, y: .75 }, 88), initialSelection: { selectedKeyIds: ['B'], activeKeyId: 'B' } },
    { id: 'relative-025', title: 'Snap · relative-grid · 0.25u', description: 'off-grid開始offsetを保ち、translationだけをSnapします。',
      layout: trio('Relative 0.25', 'relative-grid'), initialState: view({ x: 1.7, y: .75 }, 88), initialSelection: { selectedKeyIds: ['B'], activeKeyId: 'B' } },
    { id: 'eighth', title: 'Grid · 0.125u', description: 'Formal 0.125u spacing。adaptive表示倍率とは独立してSnapします。',
      layout: trio('Eighth', 'grid', { x: .125, y: .125 }), initialState: view({ x: 1.7, y: .75 }, 54) },
    { id: 'non-square', title: 'Grid · non-square', description: 'X 0.25u / Y 0.125uを別々にSnapします。',
      layout: trio('Non square', 'relative-grid', { x: .25, y: .125 }), initialState: view({ x: 1.7, y: .75 }, 88) },
    { id: 'mm', title: 'Grid · 18mm × 17mm', description: '表示単位mmでもFormal u換算したX/Y別spacingを使います。',
      layout: (() => { const value = trio('18 by 17 mm', 'grid', { x: mmToU(18), y: mmToU(17) }); value.editor.measurementUnit = 'mm'; return value })(),
      initialState: view({ x: 1.7, y: .75 }, 88) },
    { id: 'group', title: 'Group decoration drag', description: '背景・stroke・nameからdragし、members / Group visual / Boundsを一緒に動かします。',
      layout: group, initialState: view({ x: 2.2, y: 1 }, 78) },
    { id: 'rotated', title: 'Rotated Keys · World translation', description: '15° / 45°を保ったままWorld +x/+yへ移動します。',
      layout: rotated, initialState: view({ x: 1.3, y: .8 }, 88), initialSelection: { selectedKeyIds: ['rot-15', 'rot-45'], activeKeyId: 'rot-45' } },
    { id: 'iso', title: 'ISO Enter · compound move', description: '左へ張り出すSecondaryとselection silhouetteを変えずに移動します。',
      layout: isoLayout, initialState: view({ x: 1.1, y: 1.25 }, 98), initialSelection: { selectedKeyIds: ['iso-enter'], activeKeyId: 'iso-enter' } },
    { id: 'negative', title: 'Negative World coordinates', description: '負座標から／へclampなしでdragできます。',
      layout: negative, initialState: view({ x: -2.5, y: -1 }, 84), initialSelection: { selectedKeyIds: ['negative-a', 'negative-b'], activeKeyId: 'negative-b' } },
    { id: 'zoom-pan', title: 'Zoom / pan後 Move', description: 'wheel / controls / Space・middle pan後も共通CTMでPointerとWorld Geometryが一致します。',
      layout: trio('Zoom pan'), initialState: view({ x: 2, y: .5 }, 128), initialSelection: abc },
    { id: 'cancel', title: 'Escape cancel', description: 'drag中にEscape。previewを破棄し、SelectionとFormal Geometryを維持します。',
      layout: trio('Cancel'), initialState: view({ x: 1.7, y: .75 }, 88), initialSelection: abc },
  ]
}
