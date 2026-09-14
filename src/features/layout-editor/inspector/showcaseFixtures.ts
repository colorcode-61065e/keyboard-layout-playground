import type { SelectionState } from '../../../core/editor/selectionState'
import { createDefaultLayout } from '../../../core/model/defaults'
import type { KeyboardLayout, Key } from '../../../core/model/layout'
import type { ViewportState } from '../../../core/viewport/types'
import { createShowcaseIsoEnter, createShowcaseKey } from '../showcaseKeyFixtures'

export interface PropertyShowcaseCase {
  readonly id: string
  readonly title: string
  readonly description: string
  readonly layout: KeyboardLayout
  readonly initialState: ViewportState
  readonly initialSelection?: SelectionState
}

const view = (x: number, y: number, pixelsPerU = 82): ViewportState => ({ centerWorld: { x, y }, pixelsPerU })
const selected = (...ids: string[]): SelectionState => ({ selectedKeyIds: ids, activeKeyId: ids[0] })
function layoutOf(name: string, keys: Key[]): KeyboardLayout {
  const layout = createDefaultLayout({ name })
  layout.keys = keys
  layout.editor.snapMode = 'free'
  return layout
}

export function createPropertyShowcaseCases(): PropertyShowcaseCase[] {
  const formal = { ...createShowcaseKey('property-formal', -1.137, .375, 'DCS'), rotation: 30 }
  formal.shape.primary = { width: 1.25, height: .89 }
  formal.keycapStyle = { profile: 'DCS', profileRow: 5, color: '#6D5D87' }
  formal.kleRoundTrip = { originalPosition: { x: -1.137, y: .375 }, originalRotation: { x: 0, y: 0, angle: 30 } }
  const formalLayout = layoutOf('Formal properties in u', [formal])
  formalLayout.kleRoundTrip = { originalRows: [['Property']] }

  const mmKey = createShowcaseKey('mm-key', -.5, .25, 'LAK')
  mmKey.shape.primary = { width: .84, height: .89 }
  const mmLayout = layoutOf('Measurement in mm', [mmKey])
  mmLayout.editor.measurementUnit = 'mm'

  const iso = createShowcaseIsoEnter('iso-enter', -.2, -.3)
  iso.shape.stepped = true
  const isoLayout = layoutOf('Secondary geometry', [iso])

  const profile = createShowcaseKey('profile-switch', -.2, .2, 'DCS')
  profile.keycapStyle = { profile: 'DCS', profileRow: 5, color: '#466B8C' }
  const profileLayout = layoutOf('Profile union transaction', [profile])

  const warnings = createShowcaseKey('warning-key', -.1, .1, 'DSA')
  warnings.shape.primary.width = .89
  warnings.shape.stepped = true
  warnings.switchMount = 'mx'
  warnings.keycapStyle = { profile: 'DSA', profileRow: 4, color: 'red' }
  const warningLayout = layoutOf('Warning values retained', [warnings])

  const jewel = createShowcaseKey('jewel-warning', -.1, .1, 'JEWEL')
  jewel.keycapStyle = { profile: 'JEWEL', baseColor: 'invalid base', stoneColor: '#8A63A8' }
  const jewelLayout = layoutOf('Independent JEWEL colors', [jewel])

  const multiKeys = ['multi-a', 'multi-b', 'multi-c'].map((id, index) => createShowcaseKey(id, index * 1.25, .15 * index, index === 1 ? 'DCS' : 'DSA'))
  const multiLayout = layoutOf('Multi selection summary', multiKeys)

  const noneLayout = layoutOf('No selection', [createShowcaseKey('available', 0, 0, 'FLAT')])

  return [
    { id: 'formal-u', title: 'Position / Size / Absolute Rotation · u', description: 'X/Y・Primary size・absolute Rotationを編集。-45→315、360→0、450→90を確認できます。Escapeはdraftだけを破棄します。',
      layout: formalLayout, initialState: view(-.3, .9, 104), initialSelection: selected(formal.id) },
    { id: 'measurement-mm', title: 'Measurement boundary · mm', description: 'Formal Geometryはuのまま、Inspectorだけmm表示・入力。0.84u=16.002mm、0.89u=16.9545mmです。',
      layout: mmLayout, initialState: view(.1, .8, 118), initialSelection: selected(mmKey.id) },
    { id: 'secondary', title: 'ISO Enter · Secondary / Stepped', description: 'Secondary offset/sizeの編集、remove/add、stepped単独Warningを確認します。AddはPrimaryと完全重複です。',
      layout: isoLayout, initialState: view(.55, 1, 102), initialSelection: selected(iso.id) },
    { id: 'profile', title: 'Profile union · Standard ↔ JEWEL', description: 'DCS→DSA→JEWEL→DCS。profileRowを保持し、Standard colorとJEWEL baseColorを1 transactionで対応付けます。',
      layout: profileLayout, initialState: view(.5, .8, 112), initialSelection: selected(profile.id) },
    { id: 'warnings', title: 'Warnings commit, values retained', description: 'DSA row 4、0.89u + MX、stepped without Secondary、raw color “red”を保持し、Rendererだけfallbackします。',
      layout: warningLayout, initialState: view(.5, .8, 112), initialSelection: selected(warnings.id) },
    { id: 'jewel-warning', title: 'JEWEL · independent invalid color', description: 'invalid Base Colorとvalid Stone Colorを独立保持。Inspectorを開くだけではFormal値を変更しません。',
      layout: jewelLayout, initialState: view(.5, .8, 112), initialSelection: selected(jewel.id) },
    { id: 'multi', title: 'Multi-selection guard', description: '3 keys selected summaryだけを表示し、Active Keyの単一Propertyは露出しません。',
      layout: multiLayout, initialState: view(1.75, .8, 82), initialSelection: selected(...multiKeys.map(key => key.id)) },
    { id: 'none', title: 'No selection', description: 'Inspectorは編集不可summaryです。Keyを選択するとFull Inspectorへ切り替わります。',
      layout: noneLayout, initialState: view(.5, .6, 112) },
  ]
}
