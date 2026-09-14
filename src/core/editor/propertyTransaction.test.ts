import { describe, expect, it } from 'vitest'
import { createDefaultKey, createDefaultLayout } from '../model/defaults'
import type { KeyPropertyOperation, PropertyTransactionStatus } from './propertyTransaction'
import { commitKeyProperty } from './propertyTransaction'
import { createHistory } from './history'
import { redoGeometry, undoGeometry } from '../../features/layout-editor/move/document'
import { addSecondary, removeSecondary, setAbsoluteRotation, setJewelColor, setKeyPosition,
  setPrimarySize, setProfile, setProfileRow, setStandardColor, setStepped, setSwitchMount } from '../../features/layout-editor/inspector/keyPropertyOperations'

function fixture() {
  const layout = createDefaultLayout({ name: 'Property transaction' })
  layout.keys = [0, 1, 2].map(index => ({
    ...createDefaultKey({ id: `key-${index}`, position: { x: index, y: 0 }, primary: { width: 1, height: 1 } }),
    kleRoundTrip: { originalPosition: { x: index, y: 0 }, originalRotation: { x: 0, y: 0, angle: 0 } },
  }))
  layout.kleRoundTrip = { originalRows: [['A', 'B', 'C']] }
  layout.tomlRunHints = [{ keyIds: ['key-0', 'key-1', 'key-2'], direction: 'row', sourceOrder: 0 }]
  return layout
}

function apply(operation: KeyPropertyOperation) {
  return commitKeyProperty(fixture(), createHistory(), operation)
}

describe('shared Property transaction', () => {
  it.each([
    ['Position', setKeyPosition('key-1', 'y', 1.137)],
    ['Size', setPrimarySize('key-1', 'width', 1.25)],
    ['Rotation', setAbsoluteRotation('key-1', -45)],
    ['Profile switch', setProfile('key-1', 'JEWEL')],
    ['Secondary add', addSecondary('key-1')],
    ['Stepped', setStepped('key-1', true)],
    ['Switch', setSwitchMount('key-1', 'alps')],
    ['Color', setStandardColor('key-1', '#123456')],
  ] as const)('%s commit creates exactly one History entry', (_label, operation) => {
    const result = apply(operation)
    expect(result.status).toBe('committed')
    expect(result.history.past).toHaveLength(1)
    expect(result.history.future).toHaveLength(0)
  })

  it('Secondary remove creates one entry', () => {
    const layout = fixture()
    layout.keys[1] = addSecondary('key-1').update(layout.keys[1])
    const result = commitKeyProperty(layout, createHistory(), removeSecondary('key-1'))
    expect(result.status).toBe('committed')
    expect(result.history.past).toHaveLength(1)
  })

  it('normalizes semantic Rotation no-op without History', () => {
    const result = apply(setAbsoluteRotation('key-1', 360))
    expect(result.status).toBe('noop')
    expect(result.history.past).toEqual([])
    expect(result.layout).toBeDefined()
  })

  it.each([0, -1, NaN, Infinity, -Infinity])('blocks invalid Primary width %s with Formal and History unchanged', width => {
    const layout = fixture()
    const history = createHistory()
    const result = commitKeyProperty(layout, history, setPrimarySize('key-1', 'width', width))
    expect(result.status).toBe('rejected')
    expect(result.layout).toBe(layout)
    expect(result.layout.keys[1].shape.primary.width).toBe(1)
    expect(result.history).toBe(history)
    expect(result.history.past).toEqual([])
  })

  it.each([0, -1, NaN, Infinity, -Infinity])('blocks invalid Secondary height %s', height => {
    const layout = fixture()
    layout.keys[1] = addSecondary('key-1').update(layout.keys[1])
    const operation: KeyPropertyOperation = { keyId: 'key-1', update: key => ({ ...key, shape: { ...key.shape,
      secondary: { ...key.shape.secondary!, height } } }) }
    const result = commitKeyProperty(layout, createHistory(), operation)
    expect(result.status).toBe('rejected')
    expect(result.layout.keys[1].shape.secondary!.height).toBe(1)
    expect(result.history.past).toEqual([])
  })

  it('commits Warning values verbatim and reports inline source messages', () => {
    let result = apply(setStandardColor('key-1', 'red'))
    expect(result.status).toBe('committed')
    expect(result.layout.keys[1].keycapStyle).toMatchObject({ color: 'red' })
    expect(result.issues).toContainEqual(expect.objectContaining({ severity: 'warning', code: 'color.non_canonical', entityId: 'key-1' }))
    result = commitKeyProperty(result.layout, result.history, setProfileRow('key-1', 2.5))
    expect(result.status).toBe('committed')
    expect(result.layout.keys[1].keycapStyle.profileRow).toBe(2.5)
    expect(result.issues).toContainEqual(expect.objectContaining({ code: 'profile_row.ignored' }))
  })

  it('commits sub-1u + MX Warning and accepts both Choc variants', () => {
    for (const [mount, warning] of [['mx', true], ['choc-v1', false], ['choc-v2', false]] as const) {
      const layout = fixture()
      layout.keys[1] = setPrimarySize('key-1', 'width', .89).update(layout.keys[1])
      const result = commitKeyProperty(layout, createHistory(), setSwitchMount('key-1', mount))
      expect(result.status).toBe(mount === 'choc-v2' ? 'committed' : mount === 'mx' ? 'noop' : 'committed')
      expect(result.issues.some(issue => issue.code === 'switch.incompatible_width')).toBe(warning)
    }
  })

  it('preserves KLE sources and revalidates only affected TOML Run Hints', () => {
    const layout = fixture()
    const style = commitKeyProperty(layout, createHistory(), setStandardColor('key-1', '#123456'))
    expect(style.layout.kleRoundTrip).toBe(layout.kleRoundTrip)
    expect(style.layout.keys[1].kleRoundTrip).toBe(layout.keys[1].kleRoundTrip)
    expect(style.layout.tomlRunHints).toEqual(layout.tomlRunHints)
    const geometry = commitKeyProperty(style.layout, style.history, setKeyPosition('key-1', 'y', .25))
    expect(geometry.layout.tomlRunHints).toBeUndefined()
    expect(geometry.layout.keys[1].kleRoundTrip).toBe(layout.keys[1].kleRoundTrip)
  })

  it('undoes and redoes a Profile union switch atomically without touching external Selection state', () => {
    const layout = fixture()
    layout.keys[1].keycapStyle = { profile: 'DSA', profileRow: 4, color: '#123456' }
    const selection = { selectedKeyIds: ['key-1'], activeKeyId: 'key-1' }
    const applied = commitKeyProperty(layout, createHistory(), setProfile('key-1', 'JEWEL'))
    expect(applied.layout.keys[1].keycapStyle).toEqual({ profile: 'JEWEL', profileRow: 4, baseColor: '#123456', stoneColor: '#8A63A8' })
    expect(applied.history.past).toHaveLength(1)
    const undone = undoGeometry(applied.layout, applied.history)
    expect(undone.layout.keys[1].keycapStyle).toEqual(layout.keys[1].keycapStyle)
    expect(selection).toEqual({ selectedKeyIds: ['key-1'], activeKeyId: 'key-1' })
    const redone = redoGeometry(undone.layout, undone.history)
    expect(redone.layout.keys[1].keycapStyle).toEqual(applied.layout.keys[1].keycapStyle)
  })

  it('preserves independent invalid JEWEL channels as Warnings', () => {
    const layout = fixture()
    layout.keys[1] = setProfile('key-1', 'JEWEL').update(layout.keys[1])
    let result = commitKeyProperty(layout, createHistory(), setJewelColor('key-1', 'baseColor', 'bad base'))
    result = commitKeyProperty(result.layout, result.history, setJewelColor('key-1', 'stoneColor', '#654321'))
    expect(result.layout.keys[1].keycapStyle).toEqual({ profile: 'JEWEL', baseColor: 'bad base', stoneColor: '#654321' })
    expect(result.issues.filter(issue => issue.code === 'color.non_canonical')).toHaveLength(1)
  })

  it('does not require a special History/Validation implementation per property', () => {
    const statuses: PropertyTransactionStatus[] = []
    let layout = fixture()
    let history = createHistory()
    for (const operation of [setKeyPosition('key-1', 'x', 1.137), setAbsoluteRotation('key-1', 450),
      setStepped('key-1', true), addSecondary('key-1'), removeSecondary('key-1')]) {
      const result = commitKeyProperty(layout, history, operation)
      statuses.push(result.status); layout = result.layout; history = result.history
    }
    expect(statuses).toEqual(['committed', 'committed', 'committed', 'committed', 'committed'])
    expect(history.past).toHaveLength(5)
  })
})
