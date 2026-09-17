import { createDefaultGroup, createDefaultKey, createDefaultLayout } from '../core/model/defaults'

// Until document opening arrives, the Editor starts with an editable example layout.
export function createInitialLayout() {
  const layout = createDefaultLayout({ name: 'Untitled layout' })
  const rows = [['Esc', '1', '2', '3', '4', '5', '☆'], ['Tab', 'Q', 'W', 'E', 'R', 'T', '♡'],
    ['Shift', 'A', 'S', 'D', 'F', '英数', 'かな'], ['Ctrl', 'Alt', 'Fn', '←', '↑', '↓', '→']]
  layout.keys = rows.flatMap((row, y) => row.map((text, x) => {
    const key = createDefaultKey({ id: 'key-' + y + '-' + x, position: { x: x * 1.1, y: y * 1.1 },
      primary: { width: 1, height: 1 }, profile: 'DCS' })
    key.legend.text.center = text
    if (y === 3) key.groupId = 'navigation'
    return key
  }))
  layout.groups = [{ ...createDefaultGroup('navigation', 'Navigation'), color: '#8B5CF6' }]
  return layout
}
