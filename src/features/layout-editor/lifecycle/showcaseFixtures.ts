import type { SelectionState } from '../../../core/editor/selectionState'
import { importKle } from '../../../core/io/kle/import'
import { importToml } from '../../../core/io/toml/import'
import { createDefaultGroup, createDefaultKey, createDefaultLayout, createDefaultTag, createEmptyLegend } from '../../../core/model/defaults'
import type { Key, KeyboardLayout } from '../../../core/model/layout'
import { LEGEND_POSITIONS } from '../../../core/model/layout'
import { mmToU } from '../../../core/units/measurement'
import { createKeyFromPalettePreset, KEY_PALETTE_PRESETS } from '../palette/presets'

export const LIFECYCLE_CASES = [
  ['empty', 'Empty layout · Palette opens / all 12 Presets'],
  ['geometry', 'Geometry · rotated / ISO / JEWEL / stepped'],
  ['groups', 'Groups · members / empty / copy names'],
  ['references', '0.84u / raw values · Warning / unset / dangling'],
  ['grid', '1u right-neighbor copy · X 0.125u / Y 0.25u'],
  ['relative-grid', 'Relative grid · X 18mm / Y 17mm'],
  ['free', 'Free · fractional positions'],
  ['kle', 'KLE source · Add / Delete / Undo'],
  ['run', 'TOML Run · whole / partial copy'],
] as const
export type LifecycleCase = typeof LIFECYCLE_CASES[number][0]
export interface LifecycleFixture {
  layout: KeyboardLayout
  selection?: SelectionState
  instructions: string
}

function key(id: number, x: number, y: number, label: string): Key {
  const value = createDefaultKey({ id: 'key-' + id, position: { x, y }, primary: { width: 1, height: 1 } })
  value.legend.text.center = label
  return value
}
function selected(layout: KeyboardLayout): SelectionState {
  return { selectedKeyIds: layout.keys.map(value => value.id), activeKeyId: layout.keys[0]?.id }
}

/** Fresh documents on every fixture reset; no runtime state or shared mutable assets. */
export function createLifecycleFixture(scenario: LifecycleCase): LifecycleFixture {
  const layout = createDefaultLayout({ name: 'Lifecycle · ' + scenario })
  if (scenario === 'empty') return { layout,
    instructions: '空Layoutの初回はKey Paletteが展開済みです。閉じる／再展開、Preset選択→Canvas Click / TapとDragを比較。狭幅は1行を横scrollし、touchは下方向へ引くと配置します。EscapeとCanvas外dropも確認してください。' }
  if (scenario === 'kle') {
    const imported = importKle(JSON.stringify([{ name: 'KLE baseline' }, [{ r: 12, rx: 1, ry: 1, x: .2, f: 3 }, 'A', 'B', 'C']]))
    if (!imported.ok) throw new Error('Invalid lifecycle KLE fixture')
    return { layout: imported.layout, selection: selected(imported.layout),
      instructions: 'KLE由来の3 Key。Duplicate／Delete／UndoでsourceとIDを確認。既存Keyのsourceは保持し、複製Keyにはsourceを引き継ぎません。' }
  }
  if (scenario === 'run') {
    const imported = importToml('version = 1\n[[run]]\nstart = [0.13, 1.17]\ndirection = "row"\npitch = "18mm"\nkeys = [{legend="A"}, {legend="B"}, {legend="C"}, {legend="D"}]\n')
    if (!imported.ok) throw new Error('Invalid lifecycle TOML fixture')
    return { layout: imported.layout, selection: selected(imported.layout),
      instructions: '全4 KeyのDuplicate／CopyではRun Hint候補をID remapします。部分SelectionのCopyや中央KeyのDeleteと比べてください。' }
  }
  if (scenario === 'geometry') {
    const isoPreset = KEY_PALETTE_PRESETS.find(preset => preset.id === 'iso-enter')!
    const iso = createKeyFromPalettePreset(isoPreset, 'key-2', { x: 2.5, y: .75 })
    iso.legend.text.center = 'Enter'
    const rotated = { ...key(1, .5, 1, 'Rotate'), rotation: 23 }
    const jewel = key(3, 4.2, .75, '◆'); jewel.keycapStyle = { profile: 'JEWEL', baseColor: '#303034', stoneColor: '#8A63A8' }
    const stepped = createDefaultKey({ id: 'key-4', position: { x: 5.75, y: .75 },
      primary: { width: 1.25, height: 1 }, secondary: { offsetX: -.25, offsetY: 0, width: 1.5, height: 1 }, stepped: true })
    stepped.legend.text.center = 'Step'
    const wide = createDefaultKey({ id: 'key-5', position: { x: .25, y: 3.25 }, primary: { width: 7, height: 1 } })
    wide.legend.text.center = 'Space'
    layout.keys = [rotated, iso, jewel, stepped, wide]
    return { layout, selection: selected(layout),
      instructions: '全Key選択で開始。Duplicateは全体幅だけ右隣へ移動します。RotateまたはEnterを単独選択し、回転後の形状／Secondaryを含む幅で右隣に複製されることも確認。Copy→Paste→Pasteはコピー時点の同じ幅ずつ進みます。' }
  }
  layout.keys = [key(1, .13, 1.17, 'A'), key(2, 1.38, 1.17, 'B'), key(3, 2.63, 1.17, 'C')]
  if (scenario === 'groups') {
    layout.groups = [createDefaultGroup('group-1', 'Cluster'), createDefaultGroup('group-2', 'Empty'),
      createDefaultGroup('group-3', 'Cluster (copy)'), createDefaultGroup('group-4', 'Cluster (copy 2)')]
    layout.tags = [createDefaultTag('tag-1', 'Shared')]
    layout.keys.forEach(value => { value.groupId = 'group-1'; value.tagIds = ['tag-1'] })
    return { layout, selection: selected(layout),
      instructions: '通常Duplicateは元Group所属で右隣へ追加。Entities → Groups → ClusterのDuplicate Group／Copy Groupは新Groupを作ります。幅にGroup表示の余白や名前を含めないこと、EmptyではSelectionを維持することを確認してください。' }
  }
  if (scenario === 'references') {
    layout.groups = [{ ...createDefaultGroup('group-1', 'Raw Group'), color: 'raw-group-color' }]
    layout.tags = [createDefaultTag('tag-1', 'Shared'), createDefaultTag('tag-2', 'Unused')]
    const [a, b, c] = layout.keys
    a.shape.primary = { width: .84, height: .84 }
    a.keycapStyle = { profile: 'LAK', color: 'raw-key-color' }
    a.groupId = 'missing-group'; a.tagIds = ['tag-1', 'missing-tag', 'tag-1']
    a.legend.defaultSize = 3; a.legend.defaultColor = 'raw-legend-color'
    delete b.switchMount; b.legend = createEmptyLegend(); b.legend.text.center = 'Unset'; b.groupId = 'group-1'
    c.legend = { text: {}, colors: {}, sizes: {}, kleHtml: {} }
    LEGEND_POSITIONS.forEach((position, index) => {
      c.legend.text[position] = index === 4 ? '  line\nbreak  ' : String(index + 1)
      c.legend.colors[position] = index === 0 ? 'raw-slot-color' : '#123456'
      c.legend.sizes[position] = 3
      c.legend.kleHtml![position] = '<b>' + position + '</b>'
    })
    layout.keys[2] = { ...c, position: { x: 4, y: 1.17 } }
    return { layout, selection: selected(layout),
      instructions: 'Aだけを選ぶと0.84u幅ぶん右隣へ複製できます。Warningは補正せず保持。Aはsize 3／重複・Missing参照、Bはunset、Cは12slot／実改行／inert HTML。Copy後の元編集や参照先削除でもpayloadは固定です。' }
  }
  layout.editor.snapMode = scenario
  layout.editor.gridSpacing = scenario === 'relative-grid' ? { x: mmToU(18), y: mmToU(17) } : { x: .125, y: .25 }
  if (scenario === 'relative-grid') layout.editor.measurementUnit = 'mm'
  return { layout, selection: selected(layout),
    instructions: 'Aだけを選んでDuplicateすると1u右隣へ追加します。全3 Keyでは全体幅3.5uぶん移動。Snap／Grid／u・mm表示を変えてもDuplicate / Pasteの幅は変わりません。Copy→Paste→Pasteはコピー時点の幅で進み、新規配置のSnapとは別です。' }
}
