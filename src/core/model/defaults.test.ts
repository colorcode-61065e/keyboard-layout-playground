import { describe, expect, it } from 'vitest'
import { createDefaultGroup, createDefaultJewelStyle, createDefaultKey, createDefaultLayout, createDefaultTag, createEmptyLegend } from './defaults'
import { LEGEND_POSITIONS } from './layout'
import type { KeycapStyle } from './layout'

const input = { id: 'key-1', position: { x: -2, y: 3 }, primary: { width: 1, height: 1 } }

describe('UI defaults (not Format Import defaults)', () => {
  it('creates an empty layout with all specified editor and appearance defaults', () => {
    expect(createDefaultLayout({ name: 'Test', author: '作者' })).toEqual({
      version: 1, metadata: { name: 'Test', author: '作者' }, appearance: { backgroundColor: '#E8E8E8' },
      editor: { gridSpacing: { x: 0.25, y: 0.25 }, measurementUnit: 'u', snapMode: 'grid', showGrid: true, showGroups: true, groupOpacity: 0.25 },
      keys: [], parts: [], groups: [], tags: [],
    })
  })
  it.each([1, 2])('creates a %su DSA / mx key', width => {
    const key = createDefaultKey({ ...input, primary: { width, height: 1 } })
    expect(key.rotation).toBe(0)
    expect(key.keycapStyle).toEqual({ profile: 'DSA', color: '#F5F3ED' })
    expect(key.switchMount).toBe('mx')
    expect(key.position).toEqual(input.position)
    expect(key.shape).toEqual({ primary: { width, height: 1 }, stepped: false })
    expect(key.legend).toEqual({ text: {}, colors: {}, sizes: {}, defaultSize: 5 })
    expect(key.tagIds).toEqual([])
    expect(Object.keys(key).sort()).toEqual(['id', 'keycapStyle', 'legend', 'position', 'rotation', 'shape', 'switchMount', 'tagIds'])
  })
  it.each([0.84, 0.89])('creates a representative narrow %su LAK / choc-v2 key', width => {
    const key = createDefaultKey({ ...input, primary: { width, height: 1 } })
    expect(key.keycapStyle).toEqual({ profile: 'LAK', color: '#F5F3ED' })
    expect(key.switchMount).toBe('choc-v2')
    expect(key.legend.defaultSize).toBe(5)
    expect(key.rotation).toBe(0)
  })
  it.each([0.85, 0.9])('continues accepting arbitrary narrow %su through the same defaults', width => {
    const key = createDefaultKey({ ...input, primary: { width, height: width } })
    expect(key.shape.primary).toEqual({ width, height: width })
    expect(key.keycapStyle).toEqual({ profile: 'LAK', color: '#F5F3ED' })
    expect(key.switchMount).toBe('choc-v2')
    expect(key.legend.defaultSize).toBe(5)
  })
  it('creates JEWEL defaults and allows an explicit standard profile', () => {
    expect(createDefaultJewelStyle()).toEqual({ profile: 'JEWEL', baseColor: '#303034', stoneColor: '#8A63A8' })
    expect(createDefaultKey({ ...input, profile: 'JEWEL' }).keycapStyle).toEqual(createDefaultJewelStyle())
    expect(createDefaultKey({ ...input, profile: 'SA' }).keycapStyle).toEqual({ profile: 'SA', color: '#F5F3ED' })
  })
  it('creates Group and Tag with their specified colors', () => {
    expect(createDefaultGroup('group-1', 'Left')).toEqual({ id: 'group-1', name: 'Left', color: '#C9B5DD' })
    expect(createDefaultTag('tag-1', 'Thumb')).toEqual({ id: 'tag-1', name: 'Thumb', color: '#FFFFFF' })
  })
  it('owns factory objects and never mutates or aliases caller options', () => {
    const options = Object.freeze({ ...input, position: Object.freeze({ ...input.position }), primary: Object.freeze({ width: 1.25, height: 2 }), secondary: Object.freeze({ offsetX: -0.25, offsetY: 0, width: 1.5, height: 1 }), stepped: true })
    const key = createDefaultKey(options)
    expect(key.shape.secondary).toEqual(options.secondary)
    key.position.x = 77
    key.shape.primary.width = 7
    key.shape.secondary!.offsetX = 7
    key.legend.text.center = '変更'
    key.tagIds.push('t')
    expect(options.position.x).toBe(-2)
    expect(options.primary.width).toBe(1.25)
    expect(options.secondary.offsetX).toBe(-0.25)
    expect(createDefaultKey(options).tagIds).toEqual([])
    expect(createEmptyLegend()).toEqual({ text: {}, colors: {}, sizes: {} })
    const metadata = Object.freeze({ name: 'Test' })
    const first = createDefaultLayout(metadata)
    first.metadata.name = 'Changed'
    first.keys.push(key)
    first.editor.gridSpacing.x = 0.125
    expect(createDefaultLayout(metadata).keys).toEqual([])
    expect(createDefaultLayout(metadata).editor.gridSpacing.x).toBe(0.25)
    expect(metadata.name).toBe('Test')
  })
  it('uses exactly the twelve specified Legend positions in order', () => {
    expect(LEGEND_POSITIONS).toEqual(['top-left', 'top-center', 'top-right', 'center-left', 'center', 'center-right', 'bottom-left', 'bottom-center', 'bottom-right', 'front-left', 'front-center', 'front-right'])
  })
  it('rejects mixed color branches at compile time, including non-literal objects', () => {
    const mixedJewel = { profile: 'JEWEL' as const, color: '#FFFFFF', baseColor: '#303034', stoneColor: '#8A63A8' }
    // @ts-expect-error Standard color cannot be present on a JEWEL style.
    const invalidJewel: KeycapStyle = mixedJewel
    const mixedStandard = { profile: 'DSA' as const, color: '#FFFFFF', baseColor: '#303034' }
    // @ts-expect-error JEWEL color cannot be present on a standard style.
    const invalidStandard: KeycapStyle = mixedStandard
    // @ts-expect-error JEWEL requires both colors.
    const missingStone: KeycapStyle = { profile: 'JEWEL', baseColor: '#303034' }
    expect([invalidJewel, invalidStandard, missingStone]).toHaveLength(3)
  })
})
