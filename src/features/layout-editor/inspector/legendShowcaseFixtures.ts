import type { SelectionState } from '../../../core/editor/selectionState'
import { createDefaultLayout } from '../../../core/model/defaults'
import type { KeyboardLayout, Key } from '../../../core/model/layout'
import type { ViewportState } from '../../../core/viewport/types'
import { createShowcaseIsoEnter, createShowcaseKey } from '../showcaseKeyFixtures'

export interface LegendShowcaseCase {
  readonly id: string
  readonly title: string
  readonly description: string
  readonly layout: KeyboardLayout
  readonly initialState: ViewportState
  readonly initialSelection?: SelectionState
}

const view = (x = .5, y = .7, pixelsPerU = 112): ViewportState => ({ centerWorld: { x, y }, pixelsPerU })
const selected = (...ids: string[]): SelectionState => ({ selectedKeyIds: ids, activeKeyId: ids[0] })
function layoutOf(name: string, keys: Key[]) {
  const layout = createDefaultLayout({ name })
  layout.keys = keys
  layout.editor.snapMode = 'free'
  return layout
}

export function createLegendShowcaseCases(): LegendShowcaseCase[] {
  const all = createShowcaseKey('legend-all', 0, 0, 'DCS')
  all.shape.primary = { width: 2.5, height: 2 }
  all.legend = {
    text: {
      'top-left': 'TL', 'top-center': '⌘', 'top-right': '←', 'center-left': '無変換',
      center: 'Caps\nLock', 'center-right': 'かな', 'bottom-left': '  A  ',
      'bottom-center': 'A   B', 'bottom-right': '<b>Esc</b>', 'front-left': 'FL',
      'front-center': 'FC', 'front-right': 'FR',
    },
    defaultColor: '#223344', defaultSize: 3,
    colors: { 'top-center': '#8A3B52', 'bottom-right': '#223344' },
    sizes: { 'top-right': 1, center: 5, 'front-center': 9 },
    kleHtml: { 'front-right': '<b>FR</b>' },
  }

  const imported = createShowcaseKey('legend-imported', 0, 0, 'FLAT')
  imported.shape.primary = { width: 2, height: 1.25 }
  imported.legend = { text: { center: 'Imported' }, defaultColor: 'invalid\ncolor', defaultSize: 0,
    colors: { center: 'red' }, sizes: { center: 2.5 }, kleHtml: { center: '<i>Imported</i>' } }

  const iso = createShowcaseIsoEnter('legend-iso', 0, 0)
  iso.legend.text = { 'top-left': 'ISO', center: 'Enter', 'front-right': '↵' }
  iso.legend.colors = { 'front-right': '#8A3B52' }

  const jewel = createShowcaseKey('legend-jewel', 0, 0, 'JEWEL')
  jewel.shape.primary = { width: 1.5, height: 1.5 }
  jewel.legend.text = { 'top-left': '⌘', center: 'J', 'bottom-right': 'かな', 'front-center': 'JEWEL' }
  jewel.legend.sizes = { center: 7, 'front-center': 1 }

  const rotated = { ...createShowcaseKey('legend-rotated', 0, 0, 'LAK'), rotation: 30 }
  rotated.shape.primary = { width: 2, height: 1 }
  rotated.legend.text = { 'top-left': '30°', center: 'Rotate', 'front-right': 'FR' }

  const multi = ['legend-multi-a', 'legend-multi-b', 'legend-multi-c'].map((id, index) => {
    const key = createShowcaseKey(id, index * 1.2, 0, index === 1 ? 'JEWEL' : 'DSA')
    key.legend.text.center = String(index + 1)
    return key
  })
  const available = createShowcaseKey('legend-available', 0, 0, 'CHICKLET')

  return [
    { id: 'all-positions', title: '12 positions · Text / Unicode / whitespace',
      description: 'Top 9 + Front 3、明示改行、Unicode、連続・前後space、HTML-like literal textを一つのKeyで確認します。各dotはFormal dataの存在を示します。',
      layout: layoutOf('Legend 12 positions', [all]), initialState: view(1.2, 1.2, 104), initialSelection: selected(all.id) },
    { id: 'imported-values', title: 'Imported values · Warning / KLE HTML',
      description: 'invalid raw color、default size 0、position size 2.5を開いただけでは変更しません。style-only editではKLE HTMLを保持し、Text変更で同位置だけ破棄します。',
      layout: layoutOf('Imported Legend values', [imported]), initialState: view(1, .8), initialSelection: selected(imported.id) },
    { id: 'iso-enter', title: 'ISO Enter · Primary-based positions',
      description: 'Secondaryへposition基準を拡張せず、Top / Front LegendをPrimary Rectangle基準で編集します。',
      layout: layoutOf('ISO Legend', [iso]), initialState: view(.65, 1.1, 104), initialSelection: selected(iso.id) },
    { id: 'jewel', title: 'JEWEL · same 12-position contract',
      description: 'stone回避やfont変更をせず、Standard Keyと同じ位置・色・size解決を使います。',
      layout: layoutOf('JEWEL Legend', [jewel]), initialState: view(.8, .85), initialSelection: selected(jewel.id) },
    { id: 'rotated', title: 'Rotated Key · Local Legend positions',
      description: 'Formal Legend positionはLocalのまま、既存RendererがKey本体と一緒に30°回転します。',
      layout: layoutOf('Rotated Legend', [rotated]), initialState: view(1, .6), initialSelection: selected(rotated.id) },
    { id: 'multi', title: 'Multi-selection guard', description: '3 keys selected summaryだけを表示し、Active KeyのLegendは編集しません。',
      layout: layoutOf('Legend multi guard', multi), initialState: view(1.7, .7, 84), initialSelection: selected(...multi.map(key => key.id)) },
    { id: 'none', title: 'No selection', description: 'No key selected summaryからKeyを選ぶと、PositionはCenterで開始します。',
      layout: layoutOf('Legend no selection', [available]), initialState: view(.5, .6) },
  ]
}
