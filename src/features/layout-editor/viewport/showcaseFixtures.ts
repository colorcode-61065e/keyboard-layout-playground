import { createDefaultKey, createDefaultLayout } from '../../../core/model/defaults'
import type { KeyboardLayout, KeycapStyle } from '../../../core/model/layout'
import type { ViewportState } from '../../../core/viewport/types'

export interface ViewportCase { id: string; title: string; description: string; layout: KeyboardLayout; initialState: ViewportState }
function layoutOf(name: string, columns: number, rows: number, x = 0, y = 0) {
  const layout = createDefaultLayout({ name })
  const profiles: KeycapStyle['profile'][] = ['DCS', 'DSA', 'DOYS', 'LAK', 'LCK', 'JEWEL']
  layout.keys = Array.from({ length: columns * rows }, (_, i) => {
    const key = createDefaultKey({ id: name + '-' + i, position: { x: x + i % columns, y: y + Math.floor(i / columns) },
      primary: { width: 1, height: 1 }, profile: profiles[i % profiles.length] })
    key.legend.text.center = String.fromCharCode(65 + i % 26)
    return key
  })
  return layout
}
export function createViewportCases(): ViewportCase[] {
  const standard = layoutOf('Default', 6, 3)
  const item = (id: string, title: string, layout: KeyboardLayout, centerWorld = { x: 3, y: 1.5 }, pixelsPerU = 64,
    description = 'Fit / wheel / Space drag / middle dragを確認できます。'): ViewportCase =>
    ({ id, title, description, layout, initialState: { centerWorld, pixelsPerU } })
  const grid = (x: number, y: number, mm = false) => ({ ...standard,
    editor: { ...standard.editor, gridSpacing: { x, y }, measurementUnit: mm ? 'mm' as const : 'u' as const } })
  return [
    item('default', 'Default viewport · 0.25u × 0.25u', standard),
    item('eighth', '0.125u × 0.125u', grid(.125, .125)),
    item('rectangle', 'Non-square · 0.25u × 0.5u', grid(.25, .5)),
    item('mm', '18mm × 17mm · internal u', grid(18 / 19.05, 17 / 19.05, true)),
    item('out', 'Zoom out · 16 px/u', standard, undefined, 16),
    item('in', 'Zoom in · 128 px/u', standard, undefined, 128),
    item('negative', 'Negative coordinates · origin (0, 0)', layoutOf('Negative', 6, 3, -3, -2), { x: 0, y: 0 }),
    item('wide', 'Wide layout · Fit / pan', layoutOf('Wide', 24, 2), { x: 12, y: 1 }),
    item('tall', 'Tall layout · Fit', layoutOf('Tall', 2, 16), { x: 1, y: 8 }),
    item('single', 'One key · Fit max 96 px/u', layoutOf('One', 1, 1), { x: .5, y: .5 }),
    item('hidden', 'showGrid = false', { ...standard, editor: { ...standard.editor, showGrid: false } }),
    item('dark', 'Dark background · subtle light grid', { ...standard, appearance: { backgroundColor: '#24222A' } }),
    item('empty', 'Empty layout · Fit resets to origin / 64 px/u', createDefaultLayout({ name: 'Empty' })),
  ]
}
