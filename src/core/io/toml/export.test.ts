import { expect, it } from 'vitest'
import fc from 'fast-check'
import completeExample from './fixtures/complete-example.toml?raw'
import { createDefaultKey, createDefaultLayout } from '../../model/defaults'
import { LEGEND_POSITIONS } from '../../model/layout'
import type { Key, KeyboardLayout } from '../../model/layout'
import { rotateKeyAroundPivot } from '../../geometry/rotation'
import { exportToml } from './export'
import { importToml } from './import'

function key(id: string, x = 0, y = 0): Key {
  return createDefaultKey({ id, position: { x, y }, primary: { width: 1, height: 1 } })
}
function layout(keys: Key[] = []): KeyboardLayout {
  return { ...createDefaultLayout({ name: '' }), keys }
}
function imported(text: string): KeyboardLayout {
  const result = importToml(text)
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  return result.layout
}
function roundTrip(model: KeyboardLayout, order = model.keys.map(k => k.id)) {
  const result = exportToml(model)
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  const after = imported(result.text)
  expect(after.keys.map(k => k.id)).toEqual(order)
  const second = exportToml(after)
  expect(second.ok).toBe(true)
  if (second.ok) expect(second.text).toBe(result.text)
  expect(exportToml(model)).toEqual(result)
  return { ...result, after }
}
it('exports an empty document with fixed section order, LF and one final newline', () => {
  const model = layout()
  const { text, after } = roundTrip(model)
  expect(text).toBe('version = 1\n\n[metadata]\nname = ""\n\n[appearance]\nbackground_color = "#E8E8E8"\n\n[editor]\ngrid_spacing = 0.25\nmeasurement_unit = "u"\nsnap_mode = "grid"\nshow_grid = true\nshow_groups = true\ngroup_opacity = 0.25\n')
  expect(after).toEqual(model)
})
it('keeps metadata, editor values, group/tag order and explicit IDs without inferred defaults', () => {
  const model = layout([key('arbitrary')])
  model.metadata = { name: 'N', author: '', description: 'D' }
  model.editor = { gridSpacing: { x: 0.125, y: 0.125 }, measurementUnit: 'u', snapMode: 'relative-grid', showGrid: false, showGroups: false, groupOpacity: 0.75 }
  model.groups = [{ id: 'z', name: '', color: '#123456' }, { id: 'a', name: 'A', color: '#FFFFFF' }]
  model.tags = [{ id: 'y', name: 'Y', color: '#ABCDEF' }, { id: 'b', name: 'B', color: '#FFFFFF' }]
  model.keys[0].groupId = 'z'
  model.keys[0].tagIds = ['y', 'b']
  const { text, after } = roundTrip(model)
  expect(after).toEqual(model)
  expect(text).not.toContain('[defaults')
  expect(text.indexOf('[[group]]')).toBeLessThan(text.indexOf('[[tag]]'))
  expect(text.indexOf('[[tag]]')).toBeLessThan(text.indexOf('[[key]]'))
})
it('round-trips all legend positions and extra information in specification order', () => {
  const k = key('legend')
  for (const p of [...LEGEND_POSITIONS].reverse()) {
    k.legend.text[p] = `${p}: 日本語\n"\\\t😀`
    k.legend.colors[p] = '#ABCDEF'
    k.legend.sizes[p] = 2
  }
  k.legend.defaultColor = '#123456'
  k.legend.defaultSize = 3
  const { text, after } = roundTrip(layout([k]))
  expect(after.keys[0].legend).toEqual(k.legend)
  expect(text.indexOf('top_left')).toBeLessThan(text.indexOf('front_right'))
})
it.each(['colors', 'sizes', 'kleHtml'] as const)('does not use legend shorthand with positional %s', field => {
  const k = key('a')
  k.legend.text.center = 'A'
  if (field === 'colors') k.legend.colors.center = '#123456'
  if (field === 'sizes') k.legend.sizes.center = 2
  if (field === 'kleHtml') k.legend.kleHtml = { center: '<b>A</b>' }
  const { text, after } = roundTrip(layout([k]))
  expect(text).toContain('legend = { center = "A" }')
  expect(after.keys[0].legend).toEqual(k.legend)
})
it('uses center shorthand and normalizes empty text consistently with Import', () => {
  const a = key('a'); a.legend.text.center = 'A'
  const b = key('b'); b.legend.text.center = ''
  const { text, after } = roundTrip(layout([a, b]))
  expect(text).toContain('legend = "A"')
  expect(after.keys[1].legend.text).toEqual({})
})
it.each(['SA', 'DSA', 'DCS', 'OEM', 'CHICKLET', 'FLAT', 'DOYS', 'LAK', 'LCK'] as const)('round-trips Standard profile %s', profile => {
  const k = key('a'); k.keycapStyle = { profile, profileRow: -2, color: '#123456' }
  expect(roundTrip(layout([k])).after.keys[0]).toEqual(k)
})
it('round-trips JEWEL, ISO Secondary and every KLE semantic field without baselines', () => {
  const k = key('jewel', -1, 2)
  k.keycapStyle = { profile: 'JEWEL', baseColor: '#303034', stoneColor: '#8A63A8', profileRow: 1 }
  Object.assign(k.shape, { primary: { width: 1.25, height: 2 }, secondary: { offsetX: -0.25, offsetY: -0.5, width: 1.5, height: 1 }, stepped: true })
  k.legend.text.center = '◆'
  k.legend.kleHtml = { 'front-center': '<b>◆</b>' }
  k.kleSemantic = { nub: true, ghost: false, decal: false, switchBrand: 'Cherry', switchType: 'MX' }
  k.kleRoundTrip = { originalPosition: { x: 999, y: 999 } }
  const model = layout([k]); model.kleSemantic = { background: 'image', radii: '6px' }; model.kleRoundTrip = { originalRows: ['secret'] }
  const { text, after } = roundTrip(model)
  expect(after.keys[0]).toEqual({ ...k, kleRoundTrip: undefined })
  expect(after.kleSemantic).toEqual(model.kleSemantic)
  expect(text).not.toMatch(/original|secret|kleRoundTrip/)
  expect(text).not.toMatch(/^color = /m)
})
it('keeps warnings and unconvertible colors without inventing switch mounts', () => {
  const k = key('a'); delete k.switchMount
  k.keycapStyle.color = 'red'; k.groupId = 'missing'; k.tagIds = ['missing', 'missing']; k.shape.stepped = true
  const { issues, after } = roundTrip(layout([k]))
  expect(after.keys[0]).toEqual(k)
  expect(issues.filter(i => i.severity === 'warning').length).toBeGreaterThan(4)
})
it('normalizes valid hex case only in output as required by Canonical Export', () => {
  const model = layout([key('a')]); model.appearance.backgroundColor = '#abcdef'
  const { after } = roundTrip(model)
  expect(after.appearance.backgroundColor).toBe('#ABCDEF')
  expect(model.appearance.backgroundColor).toBe('#abcdef')
})
it.each([0, -1, NaN, Infinity])('rejects invalid geometry %s through Semantic Validation', width => {
  const k = key('a'); k.shape.primary.width = width
  const result = exportToml(layout([k]))
  expect(result.ok).toBe(false); expect(result).not.toHaveProperty('text')
  expect(result.issues.some(i => i.severity === 'error')).toBe(true)
})
it.each([0, 10, 1.5])('rejects TOML-unrepresentable legend size %s as result', size => {
  const k = key('a'); k.legend.defaultSize = size
  expect(exportToml(layout([k]))).toMatchObject({ ok: false, issues: [expect.objectContaining({ code: 'toml.export.legend_size' })] })
})
it('returns errors for fractional profile rows and unpaired Unicode surrogates', () => {
  const k = key('a'); k.keycapStyle.profileRow = 1.5
  expect(exportToml(layout([k])).ok).toBe(false)
  expect(exportToml({ ...layout(), metadata: { name: '\ud800' } })).toMatchObject({ ok: false, issues: [expect.objectContaining({ code: 'toml.export.unrepresentable' })] })
})
it('rejects positive dimensions that become zero at the serialization boundary', () => {
  const k = key('a'); k.shape.primary.width = 0.0000004
  expect(exportToml(layout([k])).ok).toBe(false)
})
it.each([
  ['row', [0, 1, 2.5], [1, 1.5, 2]], ['-row', [0, -1.5, -3.5], [1, 1.5, 2]],
  ['column', [0, 1, 2.5], [1, 1.5, 2]], ['-column', [0, -1.5, -3.5], [1, 1.5, 2]],
] as const)('round-trips mixed sizes with omitted pitch in %s', (direction, coordinates, sizes) => {
  const horizontal = direction.includes('row')
  const keys = coordinates.map((coordinate, i) => {
    const k = key(String(i), horizontal ? coordinate : 0, horizontal ? 0 : coordinate)
    k.shape.primary[horizontal ? 'width' : 'height'] = sizes[i]
    return k
  })
  const { text, after } = roundTrip(layout(keys))
  expect(text).toContain(`direction = "${direction}"`)
  expect(text).not.toContain('pitch =')
  expect(after.keys).toEqual(keys)
})
it.each(['hint', 'group', 'geometry'])('reconstructs a %s candidate and preserves all attributes', kind => {
  const model = layout([key('a', 0), key('b', 1), key('c', 2)])
  model.keys.forEach(k => { k.legend.text.center = k.id })
  if (kind === 'hint') model.tomlRunHints = [{ keyIds: ['a', 'b', 'c'], direction: 'row', sourceOrder: 0 }]
  if (kind === 'group') { model.groups = [{ id: 'g', name: 'G', color: '#FFFFFF' }]; model.keys.forEach(k => { k.groupId = 'g' }) }
  const { text, after } = roundTrip(model)
  expect(text).toContain('[[run]]'); expect(text).not.toContain('[[key]]')
  expect(after.keys).toEqual(model.keys)
})
it('uses current geometry and falls back for stale hints with irregular offsets', () => {
  const model = layout([key('a'), key('b', 1, 8), key('c', 2)])
  model.tomlRunHints = [{ keyIds: ['a', 'b', 'c'], direction: 'row', sourceOrder: 0 }]
  const { text, after } = roundTrip(model)
  expect(text).not.toContain('[[run]]'); expect(after.keys).toEqual(model.keys)
})
it('writes a later run before an independent key, changing nothing but the order', () => {
  const model = layout([key('first', -5, 7), key('a'), key('b', 1), key('c', 2)])
  model.tomlRunHints = [{ keyIds: ['a', 'b', 'c'], direction: 'row', sourceOrder: 0 }]
  const before = structuredClone(model)
  const { text, after } = roundTrip(model, ['a', 'b', 'c', 'first'])
  expect(text.match(/\[\[(run|key)\]\]/g)).toEqual(['[[run]]', '[[key]]'])
  expect(after.keys).toEqual([...model.keys.slice(1), model.keys[0]])
  expect(model).toEqual(before)
})
it('stays exportable when rounding makes a run behind an independent key', () => {
  // Not a run before rounding to six decimals, and one after it.
  const model = layout([key('first', -5, 7), key('a'), key('b', 1.0000004), key('c', 2)])
  const { text, after } = roundTrip(model, ['a', 'b', 'c', 'first'])
  expect(text.match(/\[\[(run|key)\]\]/g)).toEqual(['[[run]]', '[[key]]'])
  expect(after.keys[1].position).toEqual({ x: 1, y: 0 })
})
it('property: runs among independent keys, in any order, keep every key and canonical bytes', () => {
  const block = fc.record({ x: fc.integer({ min: -40, max: 40 }), y: fc.integer({ min: -40, max: 40 }), length: fc.integer({ min: 1, max: 6 }),
    pitch: fc.constantFrom(1, .84, .8924, 1.0000004, 1.05), column: fc.boolean(), angle: fc.constantFrom(0, 0, 0, 15, 33.3) })
  fc.assert(fc.property(fc.array(block, { minLength: 1, maxLength: 7 }), fc.constantFrom('u' as const, 'mm' as const), (blocks, unit) => {
    const model = layout(blocks.flatMap(({ x, y, length, pitch, column, angle }, b) => Array.from({ length }, (_, i) => {
      const item = key(`${b}-${i}`, x / 4 + (column ? 0 : i * pitch), y / 4 + (column ? i * pitch : 0))
      return angle === 0 ? item : { ...item, ...rotateKeyAroundPivot(item, { x: x / 4, y: y / 4 }, angle) }
    })))
    model.editor.measurementUnit = unit
    const result = exportToml(model)
    if (!result.ok) throw new Error(JSON.stringify(result.issues))
    const after = imported(result.text), byId = new Map(after.keys.map(item => [item.id, item]))
    expect(after.keys).toHaveLength(model.keys.length)
    for (const item of model.keys) {
      const same = byId.get(item.id)!
      expect(Math.hypot(same.position.x - item.position.x, same.position.y - item.position.y)).toBeLessThan(2e-6)
      expect({ ...same, position: 0, rotation: 0 }).toEqual({ ...item, position: 0, rotation: 0 })
    }
    expect(exportToml(after)).toEqual(result)
  }), { numRuns: 150 })
})
it('preserves Secondary and mixed style branches in Run items', () => {
  const model = layout([key('a'), key('b', 1), key('c', 2)])
  model.keys[1].shape.secondary = { offsetX: -0.25, offsetY: 0, width: 1.5, height: 1 }
  model.keys[1].shape.stepped = true
  model.keys[2].keycapStyle = { profile: 'JEWEL', baseColor: '#303034', stoneColor: '#8A63A8' }
  const { text, after } = roundTrip(model)
  expect(text).toContain('[[run]]'); expect(after.keys).toEqual(model.keys)
})
it('keeps tags with different ordering on each item instead of merging', () => {
  const model = layout([key('a'), key('b', 1), key('c', 2)])
  model.keys[0].tagIds = ['x', 'y']; model.keys[1].tagIds = ['y', 'x']; model.keys[2].tagIds = []
  const { after } = roundTrip(model)
  expect(after.keys.map(k => k.tagIds)).toEqual(model.keys.map(k => k.tagIds))
})
it('round-trips a 15 degree rigid Run without an additional positional approximation', () => {
  const keys = [key('a'), key('b', 1), key('c', 2)].map(k => ({ ...k, ...rotateKeyAroundPivot(k, { x: 0, y: 0 }, 15) }))
  const { text, after } = roundTrip(layout(keys))
  expect(text).toContain('rotation = 15')
  after.keys.forEach((k, i) => {
    expect(k.position.x).toBeCloseTo(keys[i].position.x, 12)
    expect(k.position.y).toBeCloseTo(keys[i].position.y, 12)
    expect(k.rotation).toBe(15)
  })
})
it.each([350, 10, -10, 360, 720])('normalizes rotation %s without changing input', rotation => {
  const k = { ...key('a'), rotation }
  const { after } = roundTrip(layout([k]))
  expect(after.keys[0].rotation).toBe(((rotation % 360) + 360) % 360)
  expect(k.rotation).toBe(rotation)
})
it('imports the unchanged full example, exports and reimports all eight keys', () => {
  const model = imported(completeExample)
  const { after, issues } = roundTrip(model)
  expect(issues).toEqual([])
  expect(after.keys).toHaveLength(8)
  expect(after.groups).toEqual(model.groups); expect(after.tags).toEqual(model.tags)
  after.keys.forEach((k, i) => {
    expect(k.position.x).toBeCloseTo(model.keys[i].position.x, 6)
    expect(k.position.y).toBeCloseTo(model.keys[i].position.y, 6)
    expect({ ...k, position: undefined }).toEqual({ ...model.keys[i], position: undefined })
  })
})
it('does not mutate frozen layout, keys, colors, legends or hints', () => {
  const model = layout([key('a'), key('b', 1), key('c', 2)])
  model.tomlRunHints = [{ keyIds: ['a', 'b', 'c'], direction: 'row', sourceOrder: 0 }]
  const before = structuredClone(model)
  function freeze(value: unknown) {
    if (value !== null && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value) }
  }
  freeze(model)
  roundTrip(model)
  expect(model).toEqual(before)
})
it('property: finite simple rows preserve geometry and canonical bytes', () => {
  fc.assert(fc.property(fc.integer({ min: -100, max: 100 }), fc.integer({ min: 1, max: 16 }), fc.integer({ min: 3, max: 8 }), (start, quarterWidth, count) => {
    const width = quarterWidth / 4
    const keys = Array.from({ length: count }, (_, i) => {
      const k = key(String(i), start + i * width); k.shape.primary.width = width; return k
    })
    const { after, text } = roundTrip(layout(keys))
    expect(text).toContain('[[run]]'); expect(after.keys).toEqual(keys)
  }), { numRuns: 50 })
})

it.each([
  [1.23456789, 1.234568], [-0, 0], [0.000001, 0.000001], [0.0000004, 0],
  [1e20, 1e20], [1e21, 1e21], [1e100, 1e100],
])('preserves independent coordinate %s at the canonical boundary as %s', (x, expected) => {
  const { after } = roundTrip(layout([key('a', x)]))
  expect(after.keys[0].position.x).toBe(expected)
})
it('wraps a rotation that rounds to 360 back to canonical zero', () => {
  const k = { ...key('a'), rotation: 359.9999999 }
  const { after, text } = roundTrip(layout([k]))
  expect(after.keys[0].rotation).toBe(0)
  expect(text).not.toContain('rotation = 360')
})
it('rejects a double-precision Run fit when serialized rotation changes canonical positions', () => {
  const keys = [key('a'), key('b', 1000), key('c', 2000)].map(k => ({ ...k, ...rotateKeyAroundPivot(k, { x: 0, y: 0 }, 0.00000049) }))
  const { text, after } = roundTrip(layout(keys))
  expect(text).not.toContain('[[run]]')
  expect(after.keys[1].position.y).toBe(0.000009)
  expect(after.keys[2].position.y).toBe(0.000017)
})
it('uses hinted rotation offsets across the 0/360 boundary without reordering', () => {
  const keys = [key('a'), key('b', 1), key('c', 2)].map(k => ({ ...k, ...rotateKeyAroundPivot(k, { x: 0, y: 0 }, 350) }))
  keys[1] = { ...keys[1], rotation: 10 }
  const model = layout(keys)
  model.tomlRunHints = [{ keyIds: ['a', 'b', 'c'], direction: 'row', sourceOrder: 0 }]
  const { text, after } = roundTrip(model)
  expect(text).toContain('rotation_offset = 20')
  expect(after.keys.map(k => k.rotation)).toEqual([350, 10, 350])
})
it('round-trips arbitrary strings in metadata, IDs and group/tag names', () => {
  const value = '日本語😀 "quote" \\path\n\t\r\u0001'
  const model = layout([key(value)])
  model.metadata = { name: value, author: value, description: value }
  model.groups = [{ id: value, name: value, color: '#FFFFFF' }]
  model.tags = [{ id: value, name: value, color: '#FFFFFF' }]
  expect(roundTrip(model).after).toEqual(model)
})

it('prefers a contiguous group before extending a geometry-only candidate', () => {
  const model = layout(Array.from({ length: 6 }, (_, i) => key(String(i), i)))
  model.groups = [{ id: 'g', name: 'G', color: '#FFFFFF' }]
  model.keys.slice(0, 3).forEach(k => { k.groupId = 'g' })
  const { after } = roundTrip(model)
  expect(after.tomlRunHints?.map(h => h.keyIds)).toEqual([['0', '1', '2'], ['3', '4', '5']])
})
it('does not force an irregular group into an offset-heavy run', () => {
  const model = layout([key('a'), key('b', 5, 9), key('c', -3, 1)])
  model.keys.forEach(k => { k.groupId = 'g' })
  const { text, after } = roundTrip(model)
  expect(text).not.toContain('[[run]]')
  expect(after.keys).toEqual(model.keys)
})
it('stabilizes common attributes when canonical rounding makes dimensions equal', () => {
  const model = layout([key('a'), key('b', 1), key('c', 2)])
  model.keys[1].shape.primary.width = 1.0000000001
  const { text, after } = roundTrip(model)
  expect(text).toContain('[[run]]')
  expect(after.keys.map(k => k.shape.primary.width)).toEqual([1, 1, 1])
  expect(model.keys[1].shape.primary.width).toBe(1.0000000001)
})
it('round-trips a regular Run with explicit pitch and common JEWEL style', () => {
  const model = layout([key('a'), key('b', 2), key('c', 4)])
  model.keys.forEach(k => { k.keycapStyle = { profile: 'JEWEL', baseColor: '#303034', stoneColor: '#8A63A8' } })
  const { text, after } = roundTrip(model)
  expect(text).toContain('pitch = 2')
  expect(after.keys).toEqual(model.keys)
})
it('retains Run item KLE flags and all HTML positions', () => {
  const model = layout([key('a'), key('b', 1), key('c', 2)])
  model.keys.forEach((k, index) => {
    k.kleSemantic = { nub: index === 0, ghost: index === 1, decal: index === 2, switchBrand: 'brand', switchType: 'type' }
    k.legend.kleHtml = Object.fromEntries(LEGEND_POSITIONS.map(p => [p, `<b>${p}</b>`]))
  })
  const { text, after } = roundTrip(model)
  expect(text).toContain('[[run]]')
  expect(after.keys).toEqual(model.keys)
})
