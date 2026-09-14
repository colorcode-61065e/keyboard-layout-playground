import type { SelectionState } from '../../../core/editor/selectionState'
import type { Anchor } from '../../../core/geometry/rect'
import { createDefaultLayout } from '../../../core/model/defaults'
import type { KeyboardLayout, Key } from '../../../core/model/layout'
import type { ViewportState } from '../../../core/viewport/types'
import { createShowcaseIsoEnter, createShowcaseKey } from '../showcaseKeyFixtures'
import type { TransformMode } from './types'

export interface TransformShowcaseCase {
  id: string
  title: string
  description: string
  layout: KeyboardLayout
  initialState: ViewportState
  initialSelection: SelectionState
  initialTransformMode: TransformMode
  initialAnchor?: Anchor
}

const view = (centerWorld: { x: number; y: number }, pixelsPerU = 82): ViewportState => ({ centerWorld, pixelsPerU })
function layoutOf(name: string, keys: Key[]) {
  const layout = createDefaultLayout({ name })
  layout.keys = keys
  layout.editor.snapMode = 'free'
  return layout
}
function sizedKey(id: string, x: number, y: number, profile: Parameters<typeof createShowcaseKey>[3], width: number, height: number) {
  const key = createShowcaseKey(id, x, y, profile)
  key.shape.primary = { width, height }
  return key
}
function selected(...ids: string[]): SelectionState { return { selectedKeyIds: ids, activeKeyId: ids[0] } }
function singleRotation(id: string, anchor: Anchor) {
  const key = { ...sizedKey(id, .25, .3, 'DCS', 1.5, 1), rotation: 15 }
  return { layout: layoutOf('Single ' + anchor, [key]), initialSelection: selected(id), initialAnchor: anchor }
}

export function createTransformShowcaseCases(): TransformShowcaseCase[] {
  const isoRotation = { ...createShowcaseIsoEnter('iso-rotate', .6, .2), rotation: 15 }
  const individual = layoutOf('Individual rotation', [
    { ...sizedKey('individual-a', -.4, .5, 'DCS', 1, 1), rotation: 15 },
    { ...sizedKey('individual-b', 1.35, .1, 'LAK', 1.5, 1), rotation: 35 },
    { ...createShowcaseIsoEnter('individual-iso', 3.65, .05), rotation: -15 },
  ])
  const selectionLayout = layoutOf('Selection rotation', [
    { ...createShowcaseKey('selection-a', -.5, .1, 'DSA'), rotation: -15 },
    sizedKey('selection-b', 1.15, 1, 'DOYS', 1.5, 1),
    { ...createShowcaseKey('selection-c', 3.2, .15, 'LCK'), rotation: 20 },
  ])
  const group = layoutOf('Group rotation', [
    createShowcaseKey('group-a', .1, .55, 'DCS'),
    { ...createShowcaseKey('group-b', 1.6, .2, 'JEWEL'), rotation: 15 },
    createShowcaseKey('outside', 3.8, .6, 'FLAT'),
  ])
  group.groups = [{ id: 'rotation-group', name: 'Rigid rotation group', color: '#6655AA' }]
  group.keys[0].groupId = group.keys[1].groupId = 'rotation-group'
  const resize = layoutOf('Primary resize', [createShowcaseKey('resize-plain', .5, .5, 'DSA')])
  const resize15 = layoutOf('Resize 15', [{ ...sizedKey('resize-15', .6, .5, 'DCS', 1.5, 1), rotation: 15 }])
  const resize45 = layoutOf('Resize 45', [{ ...sizedKey('resize-45', .75, .35, 'DOYS', 1.5, 1), rotation: 45 }])
  const isoResize = layoutOf('ISO resize', [{ ...createShowcaseIsoEnter('iso-resize', .8, .1), rotation: 15 }])
  const moveRegression = layoutOf('Move regression', [createShowcaseKey('move-a', -.1, .5, 'DCS'),
    createShowcaseKey('move-b', 1.35, .25, 'DSA'), createShowcaseKey('move-c', 2.8, .55, 'LAK')])
  const rotations: TransformShowcaseCase[] = ([
    ['single-center', 'Single Rotation · center', '中心pivot。回転後にもう一度handleをdragし、最新Geometryからのsecond rotationを確認します。', 'center'],
    ['single-top-left', 'Single Rotation · top-left', 'Local Bounding Box左上を固定して回転します。', 'top-left'],
    ['single-bottom-right', 'Single Rotation · bottom-right', 'Local Bounding Box右下を固定して回転します。', 'bottom-right'],
    ['single-edge', 'Single Rotation · edge-center', '上辺中央pivotとKey向きに追従するhandleを確認します。', 'top-center'],
  ] as const).map(([id, title, description, anchor]) => ({ id, title, description,
    ...singleRotation(id, anchor), initialState: view({ x: 1, y: .9 }, 100), initialTransformMode: 'rotate-individual' }))
  return [
    ...rotations,
    { id: 'numeric-rotation', title: 'Numeric Rotation · Rotate by', description: '現在のcenter pivotへrelative deltaをApplyします。22.5°などの小数、±360°／0°の意味的No-op、Undo / Redoを確認できます。',
      layout: layoutOf('Numeric rotation', [{ ...sizedKey('numeric-rotation', .4, .35, 'DCS', 1.5, 1), rotation: 30 }]),
      initialState: view({ x: 1.15, y: .95 }, 104), initialSelection: selected('numeric-rotation'),
      initialTransformMode: 'rotate-individual', initialAnchor: 'center' },
    { id: 'iso-rotation', title: 'ISO Enter Rotation', description: '左上へ張り出すSecondaryを含むLocal Bounding Box anchor。pivotが輪郭外でも仕様どおりです。',
      layout: layoutOf('ISO rotation', [isoRotation]), initialState: view({ x: 1.15, y: 1.25 }, 98),
      initialSelection: selected('iso-rotate'), initialTransformMode: 'rotate-individual', initialAnchor: 'top-left' },
    { id: 'multi-individual', title: 'Multi · Rotate Individual', description: 'サイズ・角度・ISO Shapeが異なる3 Key。dragしたhandleのKeyがReferenceになり、同じdeltaを各pivotへ適用します。',
      layout: individual, initialState: view({ x: 2.4, y: 1.1 }, 70),
      initialSelection: selected('individual-a', 'individual-b', 'individual-iso'), initialTransformMode: 'rotate-individual', initialAnchor: 'top-left' },
    { id: 'selection-rotation', title: 'Selection Rotation · World AABB', description: '1つの共通pivotで剛体回転。commit後のframeは最新World AABBへ戻ります。',
      layout: selectionLayout, initialState: view({ x: 2, y: 1 }, 76),
      initialSelection: selected('selection-a', 'selection-b', 'selection-c'), initialTransformMode: 'rotate-selection', initialAnchor: 'center' },
    { id: 'group-rotation', title: 'Group Rotation', description: 'Group membersだけを共通World AABB pivotで回転。背景・name・Selection visualがpreviewへ追従します。',
      layout: group, initialState: view({ x: 2.2, y: 1 }, 78), initialSelection: selected('group-a', 'group-b'),
      initialTransformMode: 'rotate-selection', initialAnchor: 'bottom-right' },
    { id: 'resize', title: 'Primary Resize · 8 handles', description: '全8 handle。left / topでは反対側を固定してpositionも更新します。',
      layout: resize, initialState: view({ x: 1, y: 1 }, 112), initialSelection: selected('resize-plain'), initialTransformMode: 'resize' },
    { id: 'resize-15', title: 'Rotated Resize · 15°', description: 'PointerをKey Localへ戻し、回転角を保ったままLocal軸でResizeします。',
      layout: resize15, initialState: view({ x: 1.25, y: 1 }, 100), initialSelection: selected('resize-15'), initialTransformMode: 'resize' },
    { id: 'resize-45', title: 'Rotated Resize · 45°', description: '45°でもWorld AABBではなくPrimary Local rectangleの8 handleを使います。',
      layout: resize45, initialState: view({ x: 1.25, y: 1.1 }, 92), initialSelection: selected('resize-45'), initialTransformMode: 'resize' },
    { id: 'iso-resize', title: 'ISO Enter Resize', description: 'handleはPrimary基準。Primaryだけが変わり、Secondary offset / sizeは固定です。',
      layout: isoResize, initialState: view({ x: 1.3, y: 1.25 }, 92), initialSelection: selected('iso-resize'), initialTransformMode: 'resize' },
    { id: 'invalid-resize', title: 'Invalid Resize · rollback', description: 'right handleをleft edgeの反対側へ越すと赤表示。invalidのままreleaseすると全gestureをrollbackします。',
      layout: layoutOf('Invalid resize', [sizedKey('invalid-resize', .7, .5, 'FLAT', 1.5, 1)]),
      initialState: view({ x: 1.4, y: 1 }, 108), initialSelection: selected('invalid-resize'), initialTransformMode: 'resize' },
    { id: 'numeric-resize', title: 'Numeric Resize / History', description: 'W / Hをuで同時Apply。Undo / Redo buttonとCtrl/Cmd+Zも確認できます。',
      layout: layoutOf('Numeric resize', [createShowcaseKey('numeric-resize', .6, .4, 'JEWEL')]),
      initialState: view({ x: 1.2, y: 1 }, 106), initialSelection: selected('numeric-resize'), initialTransformMode: 'resize' },
    { id: 'move-regression', title: 'Phase 9B Move regression', description: 'Key内部dragは従来どおりMove。3 Key selectionの中央Key dragも共通translationを維持します。',
      layout: moveRegression, initialState: view({ x: 1.8, y: .9 }, 86), initialSelection: selected('move-a', 'move-b', 'move-c'),
      initialTransformMode: 'rotate-selection' },
  ]
}
