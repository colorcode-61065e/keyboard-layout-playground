import { describe, expect, it } from 'vitest'
import { commitDocument } from '../../../core/editor/documentTransaction'
import { createHistory } from '../../../core/editor/history'
import { createDefaultGroup, createDefaultLayout } from '../../../core/model/defaults'
import { setEntityColor } from './entityOperations'
import { GROUP_COLOR_PRESETS } from './tokens'

describe('Bright Group color presets', () => {
  it('has ten unique stable IDs and unique canonical values', () => {
    expect(GROUP_COLOR_PRESETS).toHaveLength(10)
    expect(new Set(GROUP_COLOR_PRESETS.map(item => item.id))).toHaveLength(10)
    expect(new Set(GROUP_COLOR_PRESETS.map(item => item.color))).toHaveLength(10)
    GROUP_COLOR_PRESETS.forEach(item => expect(item.color).toMatch(/^#[0-9A-F]{6}$/))
  })

  it('uses one Document History entry per color click and makes the same color a no-op', () => {
    const layout = createDefaultLayout({ name: 'Bright' })
    layout.groups = [createDefaultGroup('group-1', 'Bright')]
    const selected = commitDocument(layout, createHistory(), setEntityColor('group', 'group-1', GROUP_COLOR_PRESETS[0].color))
    expect(selected.status).toBe('committed')
    expect(selected.history.past).toHaveLength(1)
    const noop = commitDocument(selected.layout, selected.history, setEntityColor('group', 'group-1', GROUP_COLOR_PRESETS[0].color))
    expect(noop.status).toBe('noop')
    expect(noop.history).toBe(selected.history)
  })

  it('does not change the Formal factory default or normalize custom and invalid values', () => {
    expect(createDefaultGroup('group-1', 'Default').color).toBe('#C9B5DD')
    for (const color of ['#123456', 'invalid-color']) {
      const layout = createDefaultLayout({ name: 'Imported' })
      layout.groups = [{ ...createDefaultGroup('group-1', 'Imported'), color }]
      expect(layout.groups[0].color).toBe(color)
    }
  })
})
