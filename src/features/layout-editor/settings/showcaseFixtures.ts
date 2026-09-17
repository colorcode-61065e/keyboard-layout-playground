import { createDefaultGroup, createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { LegendPosition } from '../../../core/model/layout'

/** Same Formal fixture for every font; only the isolated size row varies from comparison size 5. */
export function createSettingsShowcaseLayout() {
  const layout = createDefaultLayout({ name: 'Legend font comparison' })
  const rows: readonly (readonly (readonly [string, number])[])[] = [
    [['A', .84], ['Q', .89], ['1', 1], ['☆', .84], ['♡', .89], ['1 !', 1.25], ['Esc', 1.25], ['Fn', 1.25]],
    [['Tab', 1.25], ['Ctrl', 1.5], ['Shift', 1.75], ['Enter', 1.75], ['Backspace', 2.25]],
    [['英数', 1.5], ['かな', 1.5], ['無変換', 1.75], ['変換', 1.5], ['半角/全角', 2.25]],
    [['← ↑ → ↓', 2.25], ['Num\nLock', 1.5]],
  ]
  rows.forEach((row, y) => {
    let x = 0
    row.forEach(([text, width]) => {
      const key = createDefaultKey({ id: 'sample-' + layout.keys.length, position: { x, y: y * 1.15 },
        primary: { width, height: 1 }, profile: width < 1 ? 'LAK' : 'DCS' })
      key.legend = { text: { center: text }, defaultSize: 5, sizes: {}, colors: {} }
      layout.keys.push(key)
      x += width + .15
    })
  })
  for (let size = 1; size <= 5; size++) {
    const key = createDefaultKey({ id: 'size-' + size, position: { x: (size - 1) * 1.65, y: 5.85 },
      primary: { width: 1.5, height: 1 }, profile: 'DCS' })
    key.legend = { text: { center: 'Aa あ' }, defaultSize: size, sizes: {}, colors: {} }
    layout.keys.push(key)
  }
  const positions: LegendPosition[] = ['top-left', 'top-center', 'center', 'bottom-right', 'front-center']
  positions.forEach((position, i) => {
    const key = createDefaultKey({ id: 'position-' + position, position: { x: i * 1.65, y: 7.15 },
      primary: { width: 1.5, height: 1 }, profile: 'DCS' })
    key.legend = { text: { [position]: ['TL', 'TC', 'C', 'BR', 'Front'][i] }, defaultSize: 5, sizes: {}, colors: {} }
    key.groupId = 'comparison-group'
    layout.keys.push(key)
  })
  const rotated = { ...createDefaultKey({ id: 'rotated', position: { x: 4.4, y: 3.5 },
    primary: { width: 1.5, height: 1 }, profile: 'DCS' }), rotation: 15 }
  rotated.legend = { text: { center: 'かな' }, defaultSize: 5, sizes: {}, colors: {} }
  const jewel = createDefaultKey({ id: 'jewel', position: { x: 6.1, y: 3.45 }, primary: { width: 1, height: 1 }, profile: 'JEWEL' })
  jewel.legend = { text: { center: '♡' }, defaultSize: 5, sizes: {}, colors: {} }
  const iso = createDefaultKey({ id: 'iso-enter', position: { x: 7.65, y: 3.45 },
    primary: { width: 1.75, height: 2 }, secondary: { offsetX: -.25, offsetY: 0, width: 2, height: 1 }, profile: 'DCS' })
  iso.legend = { text: { center: 'Enter' }, defaultSize: 5, sizes: {}, colors: {} }
  layout.keys.push(rotated, jewel, iso)
  layout.groups = [{ ...createDefaultGroup('comparison-group', 'Group theme'), color: '#8B5CF6' }]
  return layout
}
