import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'

export const MULTI_PROPERTY_CASES = [
  ['profiles', 'Same width · mixed Standard profiles'],
  ['geometry', 'Mixed widths · same height · rotation / Secondary'],
  ['colors', 'Standard colors mixed'],
  ['jewel', 'Standard + JEWEL · color not applicable'],
  ['switch', 'Switch mounts mixed / unset'],
  ['legend', 'Legend defaults mixed · move Center to Top Left'],
  ['collision', 'Legend destination collision'],
] as const
export type MultiPropertyCase = typeof MULTI_PROPERTY_CASES[number][0]
export function createMultiPropertyFixture(scenario: MultiPropertyCase) {
  const layout = createDefaultLayout({ name: 'Multi Property ' + scenario })
  layout.keys = [0, 1, 2].map(i => createDefaultKey({ id: 'bulk-' + i, position: { x: i * 2.25, y: 0 },
    primary: { width: 1.5, height: 1 }, profile: 'DSA' }))
  layout.keys.forEach((key, i) => { key.legend.text.center = ['A', '英数', '☆'][i]; key.legend.defaultSize = 5 })
  if (scenario === 'profiles') layout.keys.forEach((key, i) => { key.keycapStyle.profile = (['DSA', 'LAK', 'OEM'] as const)[i] })
  if (scenario === 'geometry') {
    layout.keys.forEach((key, i) => { key.shape.primary.width = [.84, 1.25, 2][i] })
    layout.keys[1] = { ...layout.keys[1], rotation: 15 }
    layout.keys[2].shape.secondary = { offsetX: -.25, offsetY: 0, width: 2.25, height: .5 }
  }
  if (scenario === 'colors') layout.keys.forEach((key, i) => { key.keycapStyle = { profile: 'DSA', color: ['#E8D5C0', '#9BC9DB', 'invalid raw color'][i] } })
  if (scenario === 'jewel') layout.keys[1].keycapStyle = { profile: 'JEWEL', baseColor: '#303034', stoneColor: '#8A63A8' }
  if (scenario === 'switch') {
    layout.keys[0].shape.primary.width = .84
    layout.keys[0].switchMount = 'mx'; layout.keys[1].switchMount = 'choc-v2'; delete layout.keys[2].switchMount
  }
  if (scenario === 'legend' || scenario === 'collision') {
    layout.keys[0].legend.defaultColor = '#000000'; layout.keys[1].legend.defaultColor = '#FF0000'
    layout.keys[0].legend.defaultSize = 3; delete layout.keys[2].legend.defaultSize
    layout.keys[0].legend.colors.center = '#007755'; layout.keys[0].legend.sizes.center = 2
    layout.keys[0].legend.kleHtml = { center: '<b>A</b>' }
    if (scenario === 'collision') layout.keys[1].legend.text['top-left'] = 'B'
  }
  return layout
}
